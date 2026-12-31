# Flashroom

A two-person photobooth. The host creates a private invite ID, shares its link, and captures four frames. Both guests see the live camera feeds and shared photos; after frame four, the strip editor opens so the host can choose the paper color. The finished JPEG is 600 x 1800 pixels (a 2:6 photostrip ratio).

## Run locally

```sh
npm install
npm run dev
```

Open the Vite URL in two browser tabs to try an invite. Camera permission is requested only when a guest turns on their camera.

## Run the production server

```sh
npm run build
npm start
```

The Node server serves `dist/` and the WebSocket signaling endpoint from the same origin. Set `PORT` if your host supplies a port. Deploy behind HTTPS, preserve WebSocket upgrades to `/signal`, and use a single server instance: active rooms are held in memory and end when both guests disconnect or the server restarts.

The server uses a public STUN server by default. For networks that block direct WebRTC connections, configure a TURN relay backed by coturn's shared-secret authentication:

```text
TURN_URL=turns:turn.example.com:5349
TURN_SHARED_SECRET=<your coturn static-auth-secret>
```

Keep the shared secret only in the server environment; the server derives one-hour TURN credentials for each room member. Production cross-network calls require a reachable TURN service and working UDP/TCP/TLS relay ports.

## Deploy a test instance on Render

The root `render.yaml` defines a free Node web service with the production build, start command, and `/healthz` health check. After pushing this repository to GitHub, create a Render Blueprint from it and deploy. Render provides HTTPS and WebSocket upgrades for the invite and signaling flow.

Free instances can sleep when idle, and booth rooms are held in memory, so this is suitable for testing rather than persistent production use. Keep one service instance. If camera connections fail on restrictive networks, add `TURN_URL` and `TURN_SHARED_SECRET` in the Render service environment; never commit the shared secret.

## Privacy and invite IDs

Invite IDs are random 128-bit bearer links. Share them only with the intended guest. The signaling server coordinates WebRTC setup; live camera feeds and captured images travel directly between the two browsers. Photos and rooms are session-only and are not uploaded or persisted by this app.
