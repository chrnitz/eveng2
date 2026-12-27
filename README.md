# HörBrücke G2

Echtzeit-Untertitel für die Even Realities G2: Mikrofon → ElevenLabs (Scribe v3 Live) → Text auf der Brille.

```
eveng2/
├─ app/       Even Hub Plugin (Vite + TypeScript) – läuft im Browser, im Simulator und auf der Brille
└─ backend/   Token-Server (Node/Express) – hält den ElevenLabs-API-Key geheim
```

## Erster Start (Windows, VS Code)

### 1. Backend

```powershell
cd backend
npm install
copy .env.example .env      # danach .env öffnen und ELEVENLABS_API_KEY + APP_KEY eintragen
npm start                   # läuft auf http://localhost:8787
```

Test im Browser: http://localhost:8787/health → `{"ok":true}`

### 2. App (zweites Terminal)

```powershell
cd app
npm install
copy .env.example .env
npm run dev                 # läuft auf http://localhost:5173
```

### 3. Testen

| Wie | Befehl / Adresse | Bedienung |
|---|---|---|
| Browser-Modus | Chrome: http://localhost:5173/?mock=1 | Leertaste = Start/Stopp, D = Leeren, ↑/↓ = Blättern |
| Simulator | drittes Terminal: `npm run sim` | Gesten im Simulator-Fenster |
| iPhone | `cloudflared tunnel --url http://localhost:5173`, Link + `/?mock=1` in Safari öffnen | Buttons unter der Anzeige |

Hinweis iPhone: Das Backend muss dann ebenfalls per HTTPS erreichbar sein (Render oder zweiter Tunnel) – `VITE_BACKEND_URL` in `app/.env` anpassen und `npm run dev` neu starten.

## Gesten

| Geste | Funktion |
|---|---|
| Tippen | Start / Stopp |
| Doppel-Tippen | Anzeige leeren |
| Wischen hoch / runter | im Verlauf blättern |
| Lang drücken | Brillen- ↔ Handy-Mikrofon |

## Backend auf Render

New → Web Service → Repo `chrnitz/eveng2`, Root Directory `backend`, Build `npm install`, Start `npm start`.
Unter „Environment“ `ELEVENLABS_API_KEY`, `APP_KEY` und `ALLOWED_ORIGINS` setzen.
`APP_KEY` ist der Zugangscode, den die App beim ersten Öffnen abfragt. Er gehört nie in `app/.env` oder in den Code.
Die Render-Adresse dann in `app/.env` (`VITE_BACKEND_URL`) und in `app/app.json` (network → whitelist) eintragen.

## Wichtig

- Der ElevenLabs-Key steht **nur** in `backend/.env` bzw. auf Render – nie im Code, nie auf GitHub.
- Stand: erster Entwurf (Phase 0–2 der Spezifikation), noch nicht auf echter Hardware getestet.
