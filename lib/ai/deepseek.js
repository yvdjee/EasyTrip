/* DeepSeek via its OpenAI-compatible Chat Completions API, streamed, JSON output mode.
   DeepSeek's API has no built-in web search, so plans come from the model's own knowledge. */
'use strict';
const { AIError, httpError, withRetry, readSSE, parseJson, schemaInstructions, emptyUsage } = require('./common');

const BASE = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash';

async function stream(messages, maxTokens, { apiKey, signal }) {
  const res = await fetch(`${BASE}/chat/completions`, { method: 'POST', signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, response_format: { type: 'json_object' }, stream: true, stream_options: { include_usage: true } }) });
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

async function runForTool({ apiKey, system, prompt, saveTool, maxTokens = 32000, log, signal }) {
  const total = emptyUsage();
  const messages = [{ role: 'system', content: system + '\nYou cannot browse the web: use what you know, and write "check on the day" where a detail may have changed.' },
    { role: 'user', content: prompt + schemaInstructions(saveTool) }];
  for (let attempt = 1; ; attempt++) {
    const r = await withRetry(() => stream(messages, maxTokens, { apiKey, signal }), log, 'DeepSeek');
    total.input_tokens += r.usage.input_tokens; total.cache_read_input_tokens += r.usage.cache_read_input_tokens; total.output_tokens += r.usage.output_tokens;
    try { return { input: parseJson(r.text), usage: total }; }
    catch (e) { if (attempt >= 2) throw e; log?.('reply was not valid JSON (or empty); asking again'); }
  }
}

const provider = {
  id: 'deepseek', name: 'DeepSeek', keyVar: 'DEEPSEEK_API_KEY', model: MODEL, search: null,
  note: 'Cheapest. No live web search, so opening hours and prices may be out of date — check them.',
  price: { in: Number(process.env.DEEPSEEK_PRICE_IN || 0.15), out: Number(process.env.DEEPSEEK_PRICE_OUT || 0.6), search: 0 },
  get ready() { return !!process.env.DEEPSEEK_API_KEY; },
  runForTool: opts => runForTool(Object.assign({ apiKey: process.env.DEEPSEEK_API_KEY }, opts))
};
module.exports = { provider };
