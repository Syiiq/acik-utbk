/* Suara Kak ACIK dari ElevenLabs. Kunci hanya dibaca dari variabel lingkungan Vercel (ELEVENLABS_API_KEY). */
const API = 'https://api.elevenlabs.io/v1', pakai = new Map(); let suaraId = null;
async function cariSuara(k) {
  if (process.env.ELEVENLABS_VOICE_ID) return process.env.ELEVENLABS_VOICE_ID.trim();
  if (suaraId) return suaraId;
  const r = await fetch(API + '/voices', { headers: { 'xi-api-key': k }, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error('daftar suara ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const v = (await r.json()).voices || [], buatan = v.filter(x => x.category === 'generated').sort((a, b) => (b.created_at_unix || 0) - (a.created_at_unix || 0));
  suaraId = (v.find(x => /acik/i.test(x.name)) || buatan[0] || {}).voice_id; if (!suaraId) throw new Error('belum ada suara ACIK'); return suaraId;
}
export default async function handler(req, res) {
  const gagal = (s, code) => { res.statusCode = s; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify({ code })); };
  const k = (process.env.ELEVENLABS_API_KEY || '').trim(); if (!k) return gagal(503, 'belum_siap');
  const h = req.headers, host = h['x-forwarded-host'] || h.host; let asal = ''; try { asal = new URL(h.referer || '').host; } catch {}
  if (req.method !== 'GET' || asal !== host) return gagal(403, 'dilarang');
  const t = (new URL(req.url, 'http://x').searchParams.get('t') || '').trim(); if (!t || t.length > 420) return gagal(400, 'salah');
  /* jatah per pengunjung: 1.800 huruf sehari, supaya satu orang tidak menghabiskan kuota bulanan */
  const ip = String(h['x-forwarded-for'] || '?').split(',')[0].trim(), hari = new Date().toISOString().slice(0, 10), p = pakai.get(ip); const n = p && p.hari === hari ? p.n : 0;
  if (n + t.length > 1800) return gagal(429, 'jatah'); pakai.set(ip, { hari, n: n + t.length }); if (pakai.size > 5000) pakai.delete(pakai.keys().next().value);
  try {
    const t0 = Date.now(), id = await cariSuara(k);
    const r = await fetch(`${API}/text-to-speech/${id}/stream?output_format=mp3_44100_64`, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'xi-api-key': k, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t, model_id: 'eleven_flash_v2_5', language_code: 'id', voice_settings: { stability: .45, similarity_boost: .8, speed: 1.05 } }) });
    if (!r.ok) { console.warn('suara', r.status, (await r.text()).slice(0, 300)); return gagal(502, 'gagal'); }
    const b = Buffer.from(await r.arrayBuffer()); console.log('suara 200', Date.now() - t0 + 'ms', t.length + ' huruf');
    res.statusCode = 200; res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=31536000'); res.end(b);
  } catch (e) { console.warn('suara', String(e && e.message).slice(0, 300)); gagal(502, 'gagal'); }
}
