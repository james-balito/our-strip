# OurStrip

A customizable photobooth with Solo and Duo modes. Duo guests connect with a private invite ID and share live camera feeds and captures. Customize the four-frame export with a classic vertical strip, a 2 x 2 grid, or a wide layout, plus six Solo and six couples-only paper patterns. Choose square, portrait, or landscape photo framing; built-in and custom labels, paper colors, and action toasts are included. Export dimensions adapt to the chosen layout and format, and the selected pattern appears on the finished strip without changing the booth page background.

## Run locally

```sh
npm install
npm run dev
```

Open the Vite URL in two browser tabs to try an invite. Allow camera access when prompted. If the browser has already blocked access, use the site controls beside the address bar to allow Camera, then reload the page.

## Camera troubleshooting

Camera access requires a secure browser context: `localhost` is allowed for local development, and deployed sites must use HTTPS. In Chrome or Edge, open the site controls beside the address bar, set **Camera** to **Allow**, select the correct camera, and reload. Also allow desktop apps to use the camera in Windows **Settings > Privacy & security > Camera**. Close other apps that may be using the camera.

If live camera access is blocked, the booth host can select **Use device camera or choose a photo** and capture or select one image per frame. Phones may open their native camera; desktop browsers usually open a file picker. The selected still photos are shared with the guest and used to build the strip, but this fallback does not provide a live preview.

## Production signaling with Vercel

Vercel hosts the frontend, but its serverless instances do not share the in-memory room registry. Deploy the Node service from the included Render Blueprint to provide one shared `/api/signal` WebSocket server. The Blueprint allows the production Vercel origin with `ALLOWED_ORIGINS`.

After the Render service is live, add `VITE_SIGNAL_URL` to the Vercel project's Production environment variables, using `wss://<your-render-service>.onrender.com/api/signal`, then redeploy Vercel. Use the actual hostname Render assigns. The frontend and signaling server must both use HTTPS/WSS.

## Run the production server

```sh
npm run build
npm start
```

The Node server serves `dist/` and the WebSocket signaling endpoint from the same origin. Set `PORT` if your host supplies a port. Deploy behind HTTPS, preserve WebSocket upgrades to `/api/signal`, and use a single server instance: active rooms are held in memory and end when both guests disconnect or the server restarts.

The server uses a public STUN server by default. For networks that block direct WebRTC connections, configure a TURN relay backed by coturn's shared-secret authentication:

```text
TURN_URL=turns:turn.example.com:5349
TURN_SHARED_SECRET=<your coturn static-auth-secret>
```

Keep the shared secret only in the server environment; the server derives one-hour TURN credentials for each room member. Production cross-network calls require a reachable TURN service and working UDP/TCP/TLS relay ports.

## Deploy a test instance on Render

The root `render.yaml` defines a free Node web service with the production build, start command, and `/healthz` health check. Create a Render Blueprint from this repository to deploy it. Render provides HTTPS and WebSocket upgrades for the invite and signaling flow.

Free instances can sleep when idle, and booth rooms are held in memory, so this is suitable for testing rather than persistent production use. Keep one service instance. If camera connections fail on restrictive networks, add `TURN_URL` and `TURN_SHARED_SECRET` in the Render service environment; never commit the shared secret.

## Privacy and invite IDs

Invite IDs are random 128-bit bearer links. Share them only with the intended guest. The signaling server coordinates WebRTC setup; live camera feeds and captured images travel directly between the two browsers. Photos and rooms are session-only and are not uploaded or persisted by this app.
