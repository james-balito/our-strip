import { createServer } from "node:http";
import { attachSignalingServer } from "../signaling.js";

const server = createServer();
attachSignalingServer(server);

export default server;
