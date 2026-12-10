/* Gemini (Google) via the REST API, streamed. When searches are allowed it runs in two passes:
   1) research with Grounding with Google Search → notes, 2) JSON output shaped by the save tool's schema.
   Two passes work on every Gemini model, whether or not it can mix search and structured output. */
'use strict';
const { AIError, httpError, withRetry, pace, readSSE, parseJson, schemaInstructions, emptyUsage } = require('./common');

const BASE = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
const cfg = require('./config');

async function stream(body, { apiKey, model, rpm, signal }) {
  await pace('gemini', rpm);
  const res = await fetch(`${BASE}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(body) });
  if (!res.ok) throw await httpError(res, 'Gemini', 'GEMINI_API_KEY');
  let text = '', finish = null, usage = {}, queries = new Set();
  await readSSE(res, (ev, d) => {
    if (d.error) throw new AIError(d.error.message || 'Gemini error', d.error.code || 500, (d.error.code || 500) >= 500);
    const c = d.candidates?.[0];
    for (const p of c?.content?.parts || []) if (p.text && !p.thought) text += p.text;
    if (c?.finishReason) finish = c.finishReason;
    for (const q of c?.groundingMetadata?.webSearchQueries || []) queries.add(q);
    if (d.usageMetadata) usage = d.usageMetadata;
  });
  if (!finish) throw new AIError('Gemini stream ended early', 500, true);
  if (finish === 'MAX_TOKENS') throw new AIError('Gemini ran out of output space for this step.', 400, false);
  if (/SAFETY|RECITATION|PROHIBITED|BLOCKLIST/.test(finish)) throw new AIError(`Gemini stopped (${finish}).`, 400, false);
  return { text, usage: { input_tokens: usage.promptTokenCount || 0, output_tokens: (usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0), searches: queries.size }, queries: [...queries] };
}

async function runForTool({ apiKey, model, rpm = 0, system, prompt, saveTool, maxSearches = 8, maxTokens = 32000, log, signal }) {
  const total = emptyUsage();
  const add = u => { total.input_tokens += u.input_tokens; total.output_tokens += u.output_tokens; total.searches += u.searches; };
  let notes = '';
  if (maxSearches > 0) {
    const r = await withRetry(() => stream({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: `${prompt}\n\nSTEP 1 of 2 — RESEARCH ONLY. Use Google Search (up to ~${maxSearches} searches) to verify what this step needs: opening hours and closures on the actual dates, fees, train/bus lines, platforms, exits, fares, travel times, well-reviewed places to eat nearby with dishes and prices, and exact coordinates. Write compact factual notes with sources. Do not write the final answer yet.` }] }],
      tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 8000 } }, { apiKey, model, rpm, signal }), log, 'Gemini');
    add(r.usage); notes = r.text;
    if (r.queries.length) log?.(`searched Google ×${r.queries.length}`);
  }
  const ask = `${prompt}${notes ? `\n\nRESEARCH NOTES (from Google Search, use them):\n${notes.slice(0, 30000)}` : ''}${schemaInstructions(saveTool)}`;
  const body = schema => ({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: ask }] }],
    generationConfig: Object.assign({ maxOutputTokens: maxTokens, responseMimeType: 'application/json' }, schema ? { responseJsonSchema: saveTool.input_schema } : {}) });
  let r;
  try { r = await withRetry(() => stream(body(true), { apiKey, model, rpm, signal }), log, 'Gemini'); }
  catch (e) { if (e.status !== 400 || /output space|stopped/.test(e.message)) throw e; log?.('schema mode refused; retrying with plain JSON mode'); r = await withRetry(() => stream(body(false), { apiKey, model, rpm, signal }), log, 'Gemini'); }
  add(r.usage);
  let input;
  try { input = parseJson(r.text); }
  catch { log?.('reply was not valid JSON; asking again'); const r2 = await withRetry(() => stream(body(false), { apiKey, model, rpm, signal }), log, 'Gemini'); add(r2.usage); input = parseJson(r2.text); }
  return { input, usage: total };
}

const provider = {
  id: 'gemini', name: 'Gemini', keyVar: 'GEMINI_API_KEY', modelVar: 'GEMINI_MODEL', defaultModel: 'gemini-3.8-flash', search: 'Google Search',
  keyUrl: 'https://aistudio.google.com/apikey',
  get model() { return cfg.model(this); },
  note: 'Researches with Google Search, then writes the plan. Good second opinion.',
  price: { in: Number(process.env.GEMINI_PRICE_IN || 0.5), out: Number(process.env.GEMINI_PRICE_OUT || 3), search: Number(process.env.GEMINI_PRICE_SEARCH || 0.035) },
  get ready() { return !!cfg.key(this); },
  runForTool(opts) { return runForTool(Object.assign({ apiKey: cfg.key(this), model: this.model, rpm: cfg.rpm(this) }, opts)); },
  async listModels(apiKey) {
    const out = []; let tok = '';
    for (let page = 0; page < 5; page++) {
      const res = await fetch(`${BASE}/v1beta/models?pageSize=200${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`, { headers: { 'x-goog-api-key': apiKey } });
      if (!res.ok) throw await httpError(res, 'Gemini', 'the key');
      const j = await res.json();
      for (const m of j.models || []) {
        const id = String(m.name || '').replace(/^models\//, '');
        if (!(m.supportedGenerationMethods || []).includes('generateContent') || !/^gemini/.test(id) || /embed|image|tts|audio|live|vision|aqa/.test(id)) continue;
        out.push({ id, name: m.displayName || id });
      }
      if (!j.nextPageToken) break; tok = j.nextPageToken;
    }
    return out;
  },
  priceFor() { return { in: this.price.in, out: this.price.out, cacheRead: this.price.in / 4, search: this.price.search }; },
  recommend: { model: 'gemini-3.8-flash', depth: 'light', freeTier: { depth: 'off', rpm: 5, hint: 'Free tier: no Google Search, about 5 requests a minute and few a day on Flash — Flash-Lite allows many more per day.' } },
  async test(apiKey) {
    const res = await fetch(`${BASE}/v1beta/models?pageSize=1`, { headers: { 'x-goog-api-key': apiKey } });
    if (!res.ok) throw await httpError(res, 'Gemini', 'the key');
  }
};
module.exports = { provider };
