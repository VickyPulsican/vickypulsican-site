#!/usr/bin/env python3
"""Contact form backend for vickypulsican.com.

Listens on 127.0.0.1 only; Apache forwards POST /api/contact to it.
Each valid message is sent to Telegram (bot token + chat id from /etc/vp-contact.env).
Spam guards: honeypot field, minimum fill time, per-IP and global rate limits, size limits.
Standard library only.
"""
import json, os, re, time, urllib.parse, urllib.request
from collections import deque, defaultdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("CONTACT_PORT", "8787"))
TOKEN = os.environ.get("TG_TOKEN", "")
CHAT = os.environ.get("TG_CHAT", "")
LOG = os.environ.get("CONTACT_LOG", "/var/log/vp-contact.log")
PER_IP = (3, 3600)      # 3 messages per IP per hour
GLOBAL = (30, 3600)     # 30 messages per hour in total
EMAIL = re.compile(r"^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$")
TOPICS = {"Delegation / staking", "Partnership / new network", "Public RPC / infrastructure", "Other"}

hits = defaultdict(deque)
allhits = deque()


def limited(q, n, window, now):
    while q and now - q[0] > window:
        q.popleft()
    return len(q) >= n


def log(line):
    try:
        with open(LOG, "a") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + line + "\n")
    except OSError:
        pass


def telegram(text):
    data = urllib.parse.urlencode({"chat_id": CHAT, "text": text, "disable_web_page_preview": "true"}).encode()
    req = urllib.request.Request(f"https://api.telegram.org/bot{TOKEN}/sendMessage", data=data)
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r).get("ok", False)


class H(BaseHTTPRequestHandler):
    server_version = "vp-contact"

    def reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass

    def do_GET(self):
        self.reply(200, {"ok": True, "service": "contact"}) if self.path.rstrip("/") in ("/contact", "/health") else self.reply(404, {"ok": False})

    def do_POST(self):
        if self.path.rstrip("/") != "/contact":
            return self.reply(404, {"ok": False})
        ip = (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n <= 0 or n > 8000:
                return self.reply(413, {"ok": False, "error": "Message too long."})
            d = json.loads(self.rfile.read(n))
        except Exception:
            return self.reply(400, {"ok": False, "error": "Bad request."})
        name = str(d.get("name", "")).strip()[:80]
        email = str(d.get("email", "")).strip()[:120]
        topic = str(d.get("topic", "Other")).strip()
        msg = str(d.get("message", "")).strip()[:3000]
        if topic not in TOPICS:
            topic = "Other"
        # bots: honeypot filled or form sent faster than a human can type → pretend success, send nothing
        if d.get("website") or int(d.get("elapsed") or 0) < 3000:
            log(f"dropped bot ip={ip}")
            return self.reply(200, {"ok": True})
        if not name or not EMAIL.match(email) or len(msg) < 10:
            return self.reply(400, {"ok": False, "error": "Please fill in your name, a valid email and a message."})
        now = time.time()
        if limited(hits[ip], *PER_IP, now) or limited(allhits, *GLOBAL, now):
            log(f"rate limited ip={ip}")
            return self.reply(429, {"ok": False, "error": "Too many messages. Please try again later or email contact@vickypulsican.com."})
        hits[ip].append(now)
        allhits.append(now)
        text = f"📩 New message from vickypulsican.com\n\nName: {name}\nEmail: {email}\nTopic: {topic}\nIP: {ip}\n\n{msg}"
        try:
            ok = telegram(text)
        except Exception as e:
            ok = False
            log(f"telegram error {e!r}")
        log(f"{'sent' if ok else 'FAILED'} ip={ip} email={email} topic={topic} len={len(msg)}")
        if not ok:
            return self.reply(502, {"ok": False, "error": "Could not send right now. Please email contact@vickypulsican.com instead."})
        return self.reply(200, {"ok": True})


if __name__ == "__main__":
    if not TOKEN or not CHAT:
        raise SystemExit("TG_TOKEN and TG_CHAT must be set (see /etc/vp-contact.env)")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
