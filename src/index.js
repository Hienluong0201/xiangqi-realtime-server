
/* eslint-disable */
require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const { attachGameNamespace } = require("./namespaces/game");
const { attachWhiteboardNamespace } = require("./namespaces/whiteboard");
const { attachRtcNamespace } = require("./namespaces/rtc");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*", methods: ["GET", "POST"] } });

attachGameNamespace(io);
attachWhiteboardNamespace(io);
attachRtcNamespace(io);

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
