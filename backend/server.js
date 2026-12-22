// Token-Backend für HörBrücke G2.
// Einzige Aufgabe: mit dem geheimen ElevenLabs-API-Key ein kurzlebiges
// Einmal-Token (15 Minuten) erzeugen. Audio läuft NICHT über diesen Server.
import express from 'express';
import cors from 'cors';

const PORT = process.env.PORT || 8787;
const API_KEY = process.env.ELEVENLABS_API_KEY;
const APP_KEY = process.env.APP_KEY || '';
// Komma-getrennte Liste erlaubter Herkünfte, z. B.
// "http://localhost:5173,https://chrnitz.github.io". Leer = alle erlauben.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!API_KEY) {
  console.error('FEHLER: ELEVENLABS_API_KEY fehlt (in .env oder auf Render eintragen).');
  process.exit(1);
}

const app = express();

app.use(
  cors({
    origin: ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-app-key'],
  }),
);

// Sehr einfaches Rate-Limit: max. 30 Tokens pro Minute und IP
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip;
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (list.length >= 30) return res.status(429).json({ error: 'zu viele Anfragen' });
  list.push(now);
  hits.set(ip, list);
  next();
}

app.get('/health', (_req, res) => res.json({ ok: true }));

app.post('/api/stt-token', rateLimit, async (req, res) => {
  if (APP_KEY && req.get('x-app-key') !== APP_KEY) {
    return res.status(401).json({ error: 'falscher App-Schlüssel' });
  }
  try {
    const r = await fetch('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe', {
      method: 'POST',
      headers: { 'xi-api-key': API_KEY },
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.token) {
      console.error('ElevenLabs-Fehler', r.status, data);
      return res.status(502).json({ error: 'Token konnte nicht erzeugt werden' });
    }
    res.json({ token: data.token });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Serverfehler' });
  }
});

app.listen(PORT, () => console.log(`Token-Backend läuft auf http://localhost:${PORT}`));
