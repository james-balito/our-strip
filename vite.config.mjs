import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { attachSignalingServer } from "./signaling.js";

const signalingPlugin = {
  name: "flashroom-signaling",
  configureServer(server) {
    if (server.httpServer) attachSignalingServer(server.httpServer);
  },
};

export default defineConfig({
  plugins: [react(), signalingPlugin],
});
