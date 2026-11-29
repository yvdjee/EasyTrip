/* Shared bits for the AI providers: errors, retries, SSE parsing, JSON extraction. */
'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms));

class AIError extends Error {
  constructor(msg, status, retryable) { super(msg); this.status = status; this.retryable = retryable; }
}

async function httpError(res, provider, keyVar) {
  let msg = `HTTP ${res.status}`;
  try { const e = await res.json(); msg = e?.error?.message || e?.message || msg; } catch { /* not json */ }
  if (res.status === 401 || res.status === 403) msg = `The ${provider} API key was rejected (${res.status}). Check ${keyVar}.`;
  if (res.status === 402) msg = `${provider}: insufficient balance on the API account.`;
  return new AIError(msg, res.status, res.status === 429 || res.status >= 500);
}

async function withRetry(fn, log, name) {
  for (let attempt = 1; ; attempt++) {
    try { return await fn(); }
    catch (e) {
      const retryable = e instanceof AIError ? e.retryable : (e.name !== 'AbortError' && !(e instanceof SyntaxError));
      if (!retryable || attempt >= 4) throw e;
      const wait = 2000 * 2 ** (attempt - 1);
      log?.(`${name} busy (${e.message}); retrying in ${wait / 1000}s`);
      await sleep(wait);
    }
  }
}

/* Read a text/event-stream body, calling onEvent(eventName, parsedJson) per event. */
async function readSSE(res, onEvent) {
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
  const flush = raw => {
    let ev = 'message', data = '';
    for (const line of raw.split(/\r?\n/)) {
      if (line.startsWith('event:')) ev = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    }
    if (data && data !== '[DONE]') onEvent(ev, JSON.parse(data));
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let m;
    while ((m = /\r?\n\r?\n/.exec(buf))) { const raw = buf.slice(0, m.index); buf = buf.slice(m.index + m[0].length); flush(raw); }
  }
  if (buf.trim()) flush(buf);
}

/* Pull a JSON object out of model text (tolerates ```json fences and chatter around it). */
function parseJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { /* fall through */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new AIError('The AI did not return valid JSON.', 500, true);
}

const schemaInstructions = tool => `\n\nOUTPUT FORMAT: reply with ONE json object only (no prose, no code fences) that matches this JSON Schema for "${tool.name}" (${tool.description}):\n${JSON.stringify(tool.input_schema)}`;

const emptyUsage = () => ({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, searches: 0 });

module.exports = { sleep, AIError, httpError, withRetry, readSSE, parseJson, schemaInstructions, emptyUsage };
