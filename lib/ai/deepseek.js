/* DeepSeek via its OpenAI-compatible Chat Completions API, streamed, JSON output mode.
   DeepSeek's API has no built-in web search, so plans come from the model's own knowledge. */
'use strict';
const { AIError, httpError, withRetry, pace, readSSE, parseJson, schemaInstructions, emptyUsage } = require('./common');

const BASE = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const cfg = require('./config');

async function stream(messages, maxTokens, { apiKey, model, rpm, signal }) {
  await pace('deepseek', rpm);
  const res = await fetch(`${BASE}/chat/completions`, { method: 'POST', signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, max_tokens: maxTokens, response_format: { type: 'json_object' }, stream: true, stream_options: { include_usage: true } }) });
  if (!res.ok) throw await httpError(res, 'DeepSeek', 'DEEPSEEK_API_KEY');
  let text = '', finish = null, usage = {};
  await readSSE(res, (ev, d) => {
    if (d.error) throw new AIError(d.error.message || 'DeepSeek error', 500, true);
    const c = d.choices?.[0];
    if (c?.delta?.content) text += c.delta.content;
    if (c?.finish_reason) finish = c.finish_reason;
    if (d.usage) usage = d.usage;
  });
  if (!finish) throw new AIError('DeepSeek stream ended early', 500, true);
  if (finish === 'length') throw new AIError('DeepSeek ran out of output space for this step.', 400, false);
  const hit = usage.prompt_cache_hit_tokens || 0;
  return { text, usage: { input_tokens: (usage.prompt_tokens || 0) - hit, cache_read_input_tokens: hit, output_tokens: usage.completion_tokens || 0 } };
}

async function runForTool({ apiKey, model, rpm = 0, system, prompt, saveTool, maxTokens = 32000, log, signal }) {
  const total = emptyUsage();
  const messages = [{ role: 'system', content: system + '\nYou cannot browse the web: use what you know, and write "check on the day" where a detail may have changed.' },
    { role: 'user', content: prompt + schemaInstructions(saveTool) }];
  for (let attempt = 1; ; attempt++) {
    const r = await withRetry(() => stream(messages, maxTokens, { apiKey, model, rpm, signal }), log, 'DeepSeek');
    total.input_tokens += r.usage.input_tokens; total.cache_read_input_tokens += r.usage.cache_read_input_tokens; total.output_tokens += r.usage.output_tokens;
    try { return { input: parseJson(r.text), usage: total }; }
    catch (e) { if (attempt >= 2) throw e; log?.('reply was not valid JSON (or empty); asking again'); }
  }
}

const provider = {
  id: 'deepseek', name: 'DeepSeek', keyVar: 'DEEPSEEK_API_KEY', modelVar: 'DEEPSEEK_MODEL', defaultModel: 'deepseek-v4-flash', search: null,
  keyUrl: 'https://platform.deepseek.com/api_keys',
  get model() { return cfg.model(this); },
  note: 'Cheapest. No live web search, so opening hours and prices may be out of date — check them.',
  price: { in: Number(process.env.DEEPSEEK_PRICE_IN || 0.15), out: Number(process.env.DEEPSEEK_PRICE_OUT || 0.6), search: 0 },
  get ready() { return !!cfg.key(this); },
  runForTool(opts) { return runForTool(Object.assign({ apiKey: cfg.key(this), model: this.model, rpm: cfg.rpm(this) }, opts)); },
  async listModels(apiKey) {
    const res = await fetch(`${BASE}/models`, { headers: { authorization: `Bearer ${apiKey}` } });
    if (!res.ok) throw await httpError(res, 'DeepSeek', 'the key');
    return ((await res.json()).data || []).map(m => ({ id: m.id, name: m.id }));
  },
  priceFor() { return { in: this.price.in, out: this.price.out, cacheRead: this.price.in / 10, search: 0 }; },
  recommend: { model: 'deepseek-v4-flash', depth: 'off' },
  async test(apiKey) {
    const res = await fetch(`${BASE}/models`, { headers: { authorization: `Bearer ${apiKey}` } });
    if (!res.ok) throw await httpError(res, 'DeepSeek', 'the key');
  }
};
module.exports = { provider };
