/* Minimal Claude Messages API client (no SDK): streaming, web search, pause_turn, retries.
   Streaming is used because research turns with web search can run for minutes, longer than
   a plain HTTP request is allowed to wait for its first byte. */
'use strict';

const { AIError: ClaudeError, httpError, pace } = require('./common');
const BASE = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
const VERSION = '2023-06-01';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* One streamed request → { content, stop_reason, usage } with content blocks rebuilt from the events. */
async function streamOnce(body, { apiKey, signal }) {
  const res = await fetch(BASE + '/v1/messages', {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': VERSION },
    body: JSON.stringify(Object.assign({}, body, { stream: true }))
  });
  if (!res.ok) throw await httpError(res, 'Claude', 'the key in Settings');
  const content = []; const partial = {}; let stop_reason = null; let usage = {};
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
  const handle = (ev, data) => {
    if (ev === 'message_start') usage = Object.assign({}, data.message?.usage || {});
    else if (ev === 'content_block_start') { content[data.index] = Object.assign({}, data.content_block); if ('input' in content[data.index] && content[data.index].type !== 'web_search_tool_result') partial[data.index] = ''; }
    else if (ev === 'content_block_delta') {
      const b = content[data.index]; const d = data.delta || {};
      if (!b) return;
      if (d.type === 'text_delta') b.text = (b.text || '') + d.text;
      else if (d.type === 'input_json_delta') partial[data.index] = (partial[data.index] || '') + d.partial_json;
      else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + d.thinking;
      else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature;
      else if (d.type === 'citations_delta') (b.citations ||= []).push(d.citation);
    } else if (ev === 'content_block_stop') {
      const b = content[data.index];
      if (b && data.index in partial) { const s = partial[data.index]; b.input = s ? JSON.parse(s) : {}; delete partial[data.index]; }
    } else if (ev === 'message_delta') {
      if (data.delta?.stop_reason) stop_reason = data.delta.stop_reason;
      if (data.usage) usage = Object.assign(usage, data.usage);
    } else if (ev === 'error') {
      const t = data.error?.type || 'error';
      throw new ClaudeError(data.error?.message || t, t === 'overloaded_error' ? 529 : 500, t === 'overloaded_error' || t === 'api_error');
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const raw = buf.slice(0, i); buf = buf.slice(i + 2);
      let ev = 'message', data = '';
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) ev = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (data) handle(ev, JSON.parse(data));
    }
  }
  if (!stop_reason) throw new ClaudeError('Stream ended early', 500, true);
  return { content: content.filter(Boolean), stop_reason, usage };
}

const withRetry = (fn, log) => require('./common').withRetry(fn, log, 'Claude');

/* Run one turn until Claude calls `toolName` (our "save" tool). Handles pause_turn and a missed save.
   Returns { input, usage, searches }. */
async function runForTool({ apiKey, model, rpm = 0, system, prompt, saveTool, maxSearches = 8, maxTokens = 32000, log, signal }) {
  const tools = [];
  if (maxSearches > 0) tools.push({ type: 'web_search_20250305', name: 'web_search', max_uses: maxSearches });
  tools.push(saveTool);
  const messages = [{ role: 'user', content: prompt }];
  const total = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, searches: 0 };
  const add = u => {
    for (const k of ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']) total[k] += u?.[k] || 0;
    total.searches += u?.server_tool_use?.web_search_requests || 0;
  };
  let nudged = false;
  for (let round = 0; round < 12; round++) {
    // cache the shared prefix (tools + system) so parallel day calls re-read it at a tenth of the price
    const sys = [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }];
    const r = await withRetry(() => pace('claude', rpm).then(() => streamOnce({ model, max_tokens: maxTokens, system: sys, tools, messages }, { apiKey, signal })), log);
    add(r.usage);
    const searched = r.content.filter(b => b.type === 'server_tool_use').length;
    if (searched) log?.(`searched the web ×${searched}`);
    const call = r.content.find(b => b.type === 'tool_use' && b.name === saveTool.name);
    if (call) return { input: call.input, usage: total };
    if (r.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: r.content }); continue; }
    if (r.stop_reason === 'max_tokens') throw new ClaudeError('Claude ran out of output space for this step. Try fewer days per regenerate.', 400, false);
    if (nudged) throw new ClaudeError(`Claude finished without saving (${r.stop_reason}).`, 500, false);
    nudged = true;
    messages.push({ role: 'assistant', content: r.content });
    messages.push({ role: 'user', content: `Please call the ${saveTool.name} tool now with the complete result.` });
  }
  throw new ClaudeError('Too many continuation rounds.', 500, false);
}

const cfg = require('./config');
const provider = {
  id: 'claude', name: 'Claude', keyVar: 'ANTHROPIC_API_KEY', modelVar: 'CLAUDE_MODEL', defaultModel: 'claude-sonnet-5-5', search: 'web search',
  keyUrl: 'https://console.anthropic.com/settings/keys',
  get model() { return cfg.model(this); },
  note: 'Checks live opening hours, closures, trains and restaurants while planning. Most reliable detail.',
  price: { in: Number(process.env.CLAUDE_PRICE_IN || 2), out: Number(process.env.CLAUDE_PRICE_OUT || 10), search: Number(process.env.CLAUDE_PRICE_SEARCH || 0.01) },
  get ready() { return !!cfg.key(this); },
  runForTool(opts) { return runForTool(Object.assign({ apiKey: cfg.key(this), model: this.model, rpm: cfg.rpm(this) }, opts)); },
  async test(apiKey) {   // cheap check: list models (no tokens used)
    const res = await fetch(BASE + '/v1/models?limit=1', { headers: { 'x-api-key': apiKey, 'anthropic-version': VERSION } });
    if (!res.ok) throw await httpError(res, 'Claude', 'the key');
  },
  async listModels(apiKey) {
    const out = []; let after = '';
    for (let page = 0; page < 5; page++) {
      const res = await fetch(BASE + '/v1/models?limit=100' + (after ? '&after_id=' + encodeURIComponent(after) : ''), { headers: { 'x-api-key': apiKey, 'anthropic-version': VERSION } });
      if (!res.ok) throw await httpError(res, 'Claude', 'the key');
      const j = await res.json();
      for (const m of j.data || []) out.push({ id: m.id, name: m.display_name || m.id });
      if (!j.has_more) break; after = j.last_id;
    }
    return out;
  },
  /* USD per million tokens (cache read as its own rate); unknown models fall back to Sonnet-like prices */
  priceFor(model) {
    const m = String(model).toLowerCase();
    if (/haiku-5/.test(m)) return { in: 0.1, out: 0.5, cacheRead: 0.01, search: 0.01 };
    if (/haiku/.test(m)) return { in: 1, out: 5, cacheRead: 0.1, search: 0.01 };
    if (/opus-5-5/.test(m)) return { in: 4, out: 20, cacheRead: 0.2, search: 0.01 };
    if (/opus/.test(m)) return { in: 5, out: 25, cacheRead: 0.5, search: 0.01 };
    if (/fable|mythos/.test(m)) return { in: 8, out: 40, cacheRead: 0.8, search: 0.01 };
    if (/sonnet-5-5/.test(m)) return { in: 2, out: 10, cacheRead: 0.1, search: 0.01 };
    return { in: this.price.in, out: this.price.out, cacheRead: this.price.in / 10, search: this.price.search };
  },
  recommend: { model: 'claude-sonnet-5-5', smallModel: 'claude-haiku-5-5', depth: 'light' }
};
module.exports = { provider, runForTool, ClaudeError };
