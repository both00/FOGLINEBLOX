# FOGLINEBLOX — Website 1.0.0

A responsive, self-hosted gaming community website with account registration/sign-in, player profiles, avatar customization, friend requests, live global chat, reporting/blocking controls, and five playable original browser games.

## Included

- Email + username sign-in and registration
- Password hashing with bcrypt
- Server-side sessions in secure, HttpOnly cookies
- Persistent JSON database (`data/db.json`)
- Public player profiles and editable display name/bio
- Avatar color customization
- Player search, friend requests, accept/decline/remove
- Live global chat using Socket.IO
- Chat message filtering, rate limits, report and block actions
- Five playable games: Fog Obby, Grow a Garden, Hide & Seek, Slap Arena, Fog Tycoon
- Game score submission and leaderboard API
- Responsive dark monochrome interface

## Requirements

- Node.js 20 or newer
- npm
- Internet access for the first dependency installation

## Run on Windows

1. Extract the ZIP.
2. Open PowerShell in the extracted `FOGLINEBLOX-Website` folder.
3. Run:

```powershell
npm install
npm start
```

4. Open `http://localhost:3000` in Edge or another browser.
5. Create an account and start playing.

Stop the server with `Ctrl + C`.

## Configure before public deployment

1. Set `SESSION_SECRET` to a long, random secret (at least 32 random bytes).
2. Set `NODE_ENV=production` and `PORT` to the port your host provides.
3. Deploy to a Node.js host that supports persistent storage and WebSocket connections.
4. Use HTTPS. The session cookie is marked Secure automatically in production.
5. Back up `data/db.json` regularly.
6. Keep Node.js and dependencies updated.

Example PowerShell session secret:

```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$secret = [Convert]::ToBase64String($bytes)
[Environment]::SetEnvironmentVariable("SESSION_SECRET", $secret, "User")
```

Restart PowerShell after setting the environment variable, then run the server.

## Important production notes

This is a complete runnable first website release, not a hosted service. You still need to deploy it to a server and configure a domain before other people can access it online.

The first five games are playable browser-based single-player/AI-opponent experiences. The site has real accounts, persistent social features and live global chat, but it does not yet include a Roblox-scale multiplayer game engine, user-created game publishing, voice chat, payments, moderation staff dashboard, or FoglineBlox Studio. Those require additional infrastructure and belong in later releases.

The included JSON database is suitable for a small initial community on one persistent server. For a larger public platform, migrate to PostgreSQL, use a shared session store, add a moderation/admin console, email verification, password reset, stronger abuse detection, and automated backups before scaling.

## API overview

- `GET /api/health`
- `GET /api/games`
- `POST /api/register`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `GET /api/profile/:username`
- `PATCH /api/profile`
- `PATCH /api/avatar`
- `GET /api/players?q=...`
- `GET /api/friends`
- `POST /api/friends/request`
- `POST /api/friends/respond`
- `DELETE /api/friends/:id`
- `GET /api/messages`
- `POST /api/messages`
- `POST /api/report`
- `POST /api/block/:id`
- `POST /api/scores`
- `GET /api/leaderboard/:gameId`

## Data

The server creates `data/db.json` automatically. Keep this file private and include it in backups. Do not commit it to a public source repository.
