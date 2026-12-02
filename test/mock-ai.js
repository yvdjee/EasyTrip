/* Fake Claude / Gemini / DeepSeek APIs for local testing (no real keys, no cost).
   node test/mock-ai.js 9099  →  set ANTHROPIC_BASE_URL / GEMINI_BASE_URL / DEEPSEEK_BASE_URL to http://localhost:9099 */
'use strict';
const http = require('http');
const PORT = Number(process.argv[2] || 9099);
const DELAY = Number(process.env.MOCK_DELAY || 300);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const calls = [];

function fake(tool, prompt) {
  if (tool === 'save_outline') {
    const m = /from (\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})/.exec(prompt);
    const days = []; for (let d = new Date(m[1] + 'T12:00:00Z'); d <= new Date(m[2] + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
    const half = Math.ceil(days.length / 2);
    const hk = [...prompt.matchAll(/"key": ?"([^"]+)"/g)].map(x => x[1]);
    return { title: 'Seoul & Busan', country: 'South Korea', timezone: 'Asia/Seoul', tzLabel: 'Korea', currency: { code: 'KRW', symbol: '₩', name: 'won' }, rateHomePerLocal: 0.042,
      localLang: { name: 'Korean', label: '한국어' },
      hotels: [{ key: hk[0] || 'h1', name: 'Test Hotel Myeongdong', city: 'Seoul', checkIn: days[0], checkOut: days[half - 1], address: '1 Myeongdong-gil, Seoul', localName: '테스트 호텔', localAddress: '서울 중구 명동길 1', phone: '+82 2-000-0000', lat: 37.5636, lng: 126.9826 },
        { key: 'h2', name: 'Test Hotel Haeundae', city: 'Busan', checkIn: days[half - 1], checkOut: days[days.length - 1], lat: 35.1587, lng: 129.1604, suggested: true }],
      days: days.map((d, i) => ({ date: d, city: i < half - 1 ? 'Seoul' : 'Busan', title: i === 0 ? 'Arrive' : 'Explore ' + (i + 1), hotel: i < half - 1 ? (hk[0] || 'h1') : 'h2', plan: 'Sights' })),
      meals: { breakfast: [8000, 15000], lunch: [10000, 25000], dinner: [15000, 45000], snacks: [5000, 12000] }, emergency: [['Police', '112'], ['Ambulance', '119']] };
  }
  if (tool === 'save_day') {
    const date = /Build (\d{4}-\d{2}-\d{2})/.exec(prompt)[1];
    const late = /10am|later/i.test(prompt);
    return { date, city: 'Seoul', title: (late ? 'Late start · ' : '') + 'Palaces & markets ' + date.slice(8), wx: { hi: 13, lo: 3, txt: 'Clear' }, sun: 'Sunrise 6:30 · sunset 18:45', walk: '≈ 10 km', wear: 'Light jacket',
      stops: [
        { t: late ? '10:00' : '08:40', k: 'train', n: 'Line 3 → Gyeongbokgung', ll: [37.5759, 126.9735], tr: { line: 'Seoul Metro Line 3', from: 'Euljiro 3-ga', to: 'Gyeongbokgung', fromQ: 'Euljiro 3-ga Station', toQ: 'Gyeongbokgung Station', toJp: '경복궁역', plat: 'Towards Daehwa', dep: 'every ~5 min', arr: '+10 min', fare: 1500, exit: 'Exit 5', steps: ['Tap T-money', 'Ride 3 stops', 'Exit 5'] } },
        { t: '09:00', k: 'place', n: 'Gyeongbokgung Palace', jp: '경복궁', q: 'Gyeongbokgung Palace, Seoul', w: ['Gyeongbokgung'], ll: [37.5796, 126.977], h: '09:00–18:00 · closed Tue', f: 3000, dur: '2 h', d: 'Main royal palace.', tip: 'Guard change 10:00',
          eat: [{ n: 'Tosokchon', what: 'Samgyetang', c: [20000, 25000] }] },
        { t: '12:30', k: 'food', n: 'Lunch · tsukemen', q: 'Menya Sandaime Seoul', ll: [37.57, 126.98], eat: [{ n: 'Menya Sandaime', what: 'Tsukemen', c: [11000, 14000] }] },
        { t: '20:00', k: 'hotel', n: 'Back to hotel', hotel: 'h1' }] };
  }
  if (tool === 'save_extras') return { mustBuy: [{ n: 'Korean snacks', where: 'Olive Young', c: [5000, 20000] }], packing: ['Light jacket'], phrases: [['Thank you', 'Gamsahamnida']],
    jpCards: [{ cat: 'Taxi', en: 'Please take me here', jp: '여기로 가 주세요', ro: 'Yeogiro ga juseyo' }], notIncluded: ['Airfare', 'Hotels'], moneyTips: ['Carry about {cash} in cash.', 'Top up T-money with {topup}.'], transitPay: 'T-money OK',
    cardLines: { address: '이 주소로 가 주세요.', addressRo: 'I jusoro ga juseyo.', station: '{station}에 가고 싶어요. 몇 번 승강장이에요?', here: '여기로 가 주세요.' } };
  if (tool === 'save_hotels') return { hotels: [...prompt.matchAll(/"key":"([^"]+)","name":"([^"]+)"/g)].map(x => ({ key: x[1], name: x[2], address: 'Looked-up address for ' + x[2], localName: '새 호텔', lat: 37.5563, lng: 126.9236 })) };
  if (tool === 'save_suggestions') { const place = /visit "([^"]+)"/.exec(prompt)[1];
    return { anchor: place, places: [{ n: 'Bukchon Hanok Village', why: 'Hanok lanes 10 min from ' + place, best: 'Before 10:00', walk: '12 min walk', kind: 'sight', lat: 37.5826, lng: 126.983, source: 'https://english.visitkorea.or.kr/' },
      { n: 'Onion Anguk', why: 'Café in a hanok', best: 'Afternoon', walk: '8 min walk', kind: 'cafe', source: '' }] }; }
  return {};
}

const server = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', async () => {
    const j = body ? JSON.parse(body) : {};
    const sse = () => res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (ev, d) => res.write((ev ? `event: ${ev}\n` : '') + `data: ${JSON.stringify(d)}\n\n`);
    await sleep(DELAY);
    if (req.url === '/calls') { res.end(JSON.stringify(calls)); return; }
    if (req.method === 'GET' && /^\/(v1\/models|v1beta\/models|models)/.test(req.url)) {   // key checks
      const k = req.headers['x-api-key'] || req.headers['x-goog-api-key'] || (req.headers.authorization || '').replace('Bearer ', '');
      if (k.startsWith('bad')) { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{"error":{"message":"invalid key"}}'); return; }
      if (req.url.startsWith('/v1/models')) res.end(JSON.stringify({ data: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'].map(id => ({ id, display_name: id.replace(/-/g, ' ') })), has_more: false }));
      else if (req.url.startsWith('/v1beta/models')) res.end(JSON.stringify({ models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-embedding-001'].map(id => ({ name: 'models/' + id, displayName: id, supportedGenerationMethods: id.includes('embed') ? ['embedContent'] : ['generateContent'] })) }));
      else res.end(JSON.stringify({ data: [{ id: 'deepseek-v4-flash' }, { id: 'deepseek-v4-pro' }] }));
      return;
    }
    if (req.url.startsWith('/v1/messages')) {        // Anthropic
      if (req.headers['x-api-key'] === 'bad') { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{"error":{"message":"invalid x-api-key"}}'); return; }
      const tool = j.tools.filter(t => !t.type).pop().name; const prompt = j.messages[0].content;
      calls.push({ p: 'claude', tool });
      const input = JSON.stringify(fake(tool, prompt));
      sse();
      send('message_start', { type: 'message_start', message: { usage: { input_tokens: 3000, output_tokens: 1 } } });
      send('content_block_start', { index: 0, content_block: { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} } });
      send('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"x"}' } });
      send('content_block_stop', { index: 0 });
      send('content_block_start', { index: 1, content_block: { type: 'tool_use', id: 't1', name: tool, input: {} } });
      for (let i = 0; i < input.length; i += 200) send('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: input.slice(i, i + 200) } });
      send('content_block_stop', { index: 1 });
      send('message_delta', { delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 2500, server_tool_use: { web_search_requests: 2 } } });
      send('message_stop', {}); res.end(); return;
    }
    if (/:streamGenerateContent/.test(req.url) && /quota/.test(req.headers['x-goog-api-key'] || '')) {
      res.writeHead(429, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 20, model: gemini-3.8-flash',
        details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '37s' }] } })); return;
    }
    if (/:streamGenerateContent/.test(req.url)) {     // Gemini
      const text = j.contents[0].parts[0].text; const research = (j.tools || []).some(t => t.google_search);
      const tool = (/for "(save_\w+)"/.exec(text) || [])[1];
      calls.push({ p: 'gemini', tool: research ? 'research' : tool, schema: !!j.generationConfig?.responseJsonSchema });
      sse();
      if (research) { send('', { candidates: [{ content: { parts: [{ text: 'Notes: palace closed Tuesdays.' }] }, finishReason: 'STOP', groundingMetadata: { webSearchQueries: ['palace hours', 'subway'] } }], usageMetadata: { promptTokenCount: 2000, candidatesTokenCount: 300 } }); res.end(); return; }
      const s = JSON.stringify(fake(tool, text)); const h = Math.floor(s.length / 2);
      send('', { candidates: [{ content: { parts: [{ text: s.slice(0, h) }] } }] });
      send('', { candidates: [{ content: { parts: [{ text: s.slice(h) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 4000, candidatesTokenCount: 2000 } });
      res.end(); return;
    }
    if (req.url.startsWith('/chat/completions')) {   // DeepSeek
      const prompt = j.messages[1].content; const tool = (/for "(save_\w+)"/.exec(prompt) || [])[1];
      calls.push({ p: 'deepseek', tool, json: j.response_format?.type });
      sse(); const s = '```json\n' + JSON.stringify(fake(tool, prompt)) + '\n```';
      for (let i = 0; i < s.length; i += 300) send('', { choices: [{ delta: { content: s.slice(i, i + 300) } }] });
      send('', { choices: [{ delta: {}, finish_reason: 'stop' }] });
      send('', { choices: [], usage: { prompt_tokens: 3000, completion_tokens: 1800, prompt_cache_hit_tokens: 1000 } });
      res.write('data: [DONE]\n\n'); res.end(); return;
    }
    res.writeHead(404); res.end('{}');
  });
});
server.listen(PORT, () => console.log('mock AI on :' + PORT));
