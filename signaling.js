import { createHmac } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";

const roomPattern = /^PB-[A-Z0-9]{32}$/;

function send(socket, message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

function createIceServers(memberId) {
  const servers = [{ urls: "stun:stun.l.google.com:19302" }];
  const turnUrl = process.env.TURN_URL;
  const sharedSecret = process.env.TURN_SHARED_SECRET;

  if (turnUrl && sharedSecret) {
    const expiry = Math.floor(Date.now() / 1000) + 60 * 60;
    const username = `${expiry}:${memberId}`;
    const credential = createHmac("sha1", sharedSecret).update(username).digest("base64");
    servers.push({ urls: turnUrl, username, credential });
  }

  return servers;
}

export function attachSignalingServer(httpServer) {
  const websocketServer = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const rooms = new Map();
  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );

  httpServer.on("upgrade", (request, socket, head) => {
    let pathname;
    try {
      pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== "/api/signal") return;

    const origin = request.headers.origin;
    const host = request.headers.host;
    let originHost;
    try {
      originHost = origin ? new URL(origin).host : "";
    } catch {
      originHost = "";
    }
    if (!originHost || !host || (originHost !== host && !allowedOrigins.has(origin))) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    websocketServer.handleUpgrade(request, socket, head, (websocket) => {
      websocketServer.emit("connection", websocket, request);
    });
  });

  websocketServer.on("connection", (socket) => {
    let client;

    socket.on("message", (data, isBinary) => {
      if (isBinary || data.length > 32 * 1024) {
        socket.close(1003, "Only small JSON signaling messages are supported.");
        return;
      }

      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        send(socket, { type: "error", message: "The room message was not valid JSON." });
        return;
      }

      if (message.type === "join") {
        if (client) {
          send(socket, { type: "error", message: "This connection already joined a room." });
          return;
        }

        const roomId = typeof message.roomId === "string" ? message.roomId.toUpperCase() : "";
        const memberId = typeof message.memberId === "string" ? message.memberId.toUpperCase() : "";
        const peerId = typeof message.peerId === "string" ? message.peerId.toUpperCase() : "";
        if (![roomId, memberId, peerId].every((value) => roomPattern.test(value))) {
          send(socket, { type: "error", message: "That invite ID is not valid." });
          return;
        }

        let room = rooms.get(roomId);
        if (room?.clients.size >= 2) {
          send(socket, { type: "error", message: "This photo booth already has two people." });
          return;
        }
        if (room?.clients.has(peerId)) {
          send(socket, { type: "error", message: "That connection ID is already in this booth." });
          return;
        }

        if (!room) {
          room = { clients: new Map() };
          rooms.set(roomId, room);
        }

        const role = room.clients.size === 0 ? "host" : "guest";
        client = { socket, roomId, memberId, peerId, role };
        room.clients.set(peerId, client);
        const members = Array.from(room.clients.values(), (participant) => ({
          id: participant.memberId,
          peerId: participant.peerId,
          role: participant.role,
        }));

        send(socket, {
          type: "joined",
          roomId,
          role,
          memberId,
          peerId,
          partner: members.find((participant) => participant.peerId !== peerId) ?? null,
          members,
          iceServers: createIceServers(memberId),
        });

        for (const participant of room.clients.values()) {
          if (participant.peerId !== peerId) {
            send(participant.socket, {
              type: "partner-joined",
              partner: { id: memberId, peerId, role },
              members,
            });
          }
        }
        return;
      }

      if (message.type === "signal") {
        if (!client || typeof message.to !== "string") {
          send(socket, { type: "error", message: "Join a booth before sending a connection signal." });
          return;
        }

        const partner = rooms.get(client.roomId)?.clients.get(message.to);
        if (!partner || partner.peerId === client.peerId) {
          send(socket, { type: "error", message: "That photo-booth partner is no longer connected." });
          return;
        }

        send(partner.socket, { type: "signal", from: client.peerId, signal: message.signal });
      }
    });

    socket.on("close", () => {
      if (!client) return;
      const room = rooms.get(client.roomId);
      if (!room) return;

      room.clients.delete(client.peerId);
      if (room.clients.size === 0) {
        rooms.delete(client.roomId);
        return;
      }

      const remaining = room.clients.values().next().value;
      remaining.role = "host";
      send(remaining.socket, {
        type: "partner-left",
        members: Array.from(room.clients.values(), (participant) => ({
          id: participant.memberId,
          peerId: participant.peerId,
          role: participant.role,
        })),
      });
    });
  });

  return websocketServer;
}
