// Cloudflare Worker: contact form for vickypulsican.com
// Receives {email, message} from the website and emails it to the verified destination
// through the "Send Email" binding SEND_EMAIL. No database, no cookies.
//
// Setup (Cloudflare dashboard): Workers & Pages → Create → Worker "vp-contact" → paste this file → Deploy.
// Then Settings → Variables and Secrets → Add: CONTACT_TO = your verified mailbox (kept out of this public file),
// and Settings → Bindings → Add → Send email: name SEND_EMAIL, destination address = the same mailbox.
import { EmailMessage } from 'cloudflare:email';

const ALLOWED_ORIGINS = ['https://vickypulsican.com', 'https://www.vickypulsican.com'];
const FROM = 'website@vickypulsican.com';     // any address on the Email Routing domain
const PER_IP = 3, WINDOW_MS = 3600000;          // 3 messages per IP per hour (per worker instance)
const seen = new Map();

const cors = (origin) => ({
  'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Vary': 'Origin',
});
const json = (obj, status, origin) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) } });
const clean = (s, n) => String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (req.method !== 'POST') return json({ ok: true, service: 'contact' }, 200, origin);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ ok: false, error: 'Not allowed.' }, 403, origin);

    let d;
    try { d = await req.json(); } catch { return json({ ok: false, error: 'Bad request.' }, 400, origin); }
    const email = clean(d.email, 120);
    const message = String(d.message || '').trim().slice(0, 3000);
    if (d.website || Number(d.elapsed || 0) < 3000) return json({ ok: true }, 200, origin); // bots
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(email) || message.length < 10)
      return json({ ok: false, error: 'Please enter a valid email and a message (10+ characters).' }, 400, origin);

    const ip = req.headers.get('CF-Connecting-IP') || 'unknown', now = Date.now();
    const hits = (seen.get(ip) || []).filter((t) => now - t < WINDOW_MS);
    if (hits.length >= PER_IP) return json({ ok: false, error: 'Too many messages. Please email contact@vickypulsican.com instead.' }, 429, origin);
    hits.push(now); seen.set(ip, hits);

    const TO = env.CONTACT_TO;
    if (!TO) return json({ ok: false, error: 'Contact is not configured yet. Please email contact@vickypulsican.com.' }, 503, origin);
    const id = `<${crypto.randomUUID()}@vickypulsican.com>`;
    const raw = [
      `From: vickypulsican.com <${FROM}>`,
      'To: contact@vickypulsican.com',
      `Reply-To: ${email}`,
      `Subject: Website message from ${email}`,
      `Message-ID: ${id}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      `From: ${email}`,
      `Country: ${req.cf?.country || '?'}`,
      '',
      message,
      '',
    ].join('\r\n');
    const text = `From: ${email}\nCountry: ${req.cf?.country || '?'}\n\n${message}\n`;
    try {
      try {
        // Email Service binding (object form)
        await env.SEND_EMAIL.send({ from: FROM, to: TO, replyTo: email, subject: `Website message from ${email}`, text });
      } catch (e1) {
        // older send_email binding (raw MIME)
        await env.SEND_EMAIL.send(new EmailMessage(FROM, TO, raw));
      }
      return json({ ok: true }, 200, origin);
    } catch (e) {
      console.log('send failed', String(e));
      return json({ ok: false, error: 'Could not send right now. Please email contact@vickypulsican.com instead.' }, 502, origin);
    }
  },
};
