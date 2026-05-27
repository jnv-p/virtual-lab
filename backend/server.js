"use strict";

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
app.use(cors({ origin: "*", credentials: true }));
app.use(express.json({ limit: "200kb" }));

const PORT = process.env.PORT || 3002;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/virtual-lab";
const BROADCAST_HZ = 30;
const BROADCAST_MS = 1000 / BROADCAST_HZ;
const RECONCILE_THRESHOLD = 8;
const MAX_BODIES = 120;
const BODY_TTL_MS = 60_000;
const PID_FORCE_CAP = 0.1;
const GRAVITY_Y = 1;

const server = http.createServer(app);

// FIXED: Initialized IO with the correct CORS configuration
const io = new Server(server, {
  cors: {
    origin: "*", 
    methods: ["GET", "POST"],
    credentials: false
  },
  transports: ["websocket", "polling"],
});

// Database connection
mongoose.set("strictQuery", true);
mongoose.connect(MONGO_URI).then(() => console.log(`[mongo] connected`)).catch(console.error);

const state = {
  tick: 0,
  bodies: new Map(),
  nextId: 1,
  clients: new Map(),
};

// Physics Helpers
function round2(n) { return Math.round(n * 100) / 100; }
function round4(n) { return Math.round(n * 10000) / 10000; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function serializeBody(b) {
  return { id: b.id, clientId: b.clientId, shape: b.shape, x: b.x, y: b.y, angle: b.angle, vx: b.vx, vy: b.vy, angularVel: b.angularVel, width: b.width, height: b.height, radius: b.radius, color: b.color, isThruster: b.isThruster, targetAlt: b.targetAlt };
}

function buildSnapshot() {
  const bodies = [];
  for (const b of state.bodies.values()) {
    if (b.isStatic) continue;
    bodies.push({ id: b.id, x: round2(b.x), y: round2(b.y), a: round4(b.angle), vx: round2(b.vx), vy: round2(b.vy), av: round4(b.angularVel), isThruster: b.isThruster || undefined, targetAlt: b.isThruster ? b.targetAlt : undefined });
  }
  return { tick: state.tick, bodies };
}

// Socket Events
io.on("connection", (socket) => {
  console.log(`[connect] ${socket.id}`);
  
  socket.emit("world:init", { tick: state.tick, bodies: [...state.bodies.values()].map(serializeBody) });

  socket.on("body:create", (raw, ack) => {
    const id = state.nextId++;
    const body = { id, clientId: socket.id, shape: raw.shape, x: raw.x, y: raw.y, vx: 0, vy: 0, isStatic: false, lastSeen: Date.now() };
    state.bodies.set(id, body);
    if (typeof ack === "function") ack({ ok: true, id });
    socket.broadcast.emit("body:created", body);
  });

  socket.on("body:updates", (updates) => {
    if (!Array.isArray(updates)) return;
    updates.forEach(upd => {
      const b = state.bodies.get(upd.id);
      if (b) {
        b.x = upd.x; b.y = upd.y; b.vx = upd.vx; b.vy = upd.vy; b.lastSeen = Date.now();
      }
    });
  });
});

// Broadcast Loop
const broadcastLoop = setInterval(() => {
  state.tick++;
  if (io.engine.clientsCount > 0) io.emit("world:snapshot", buildSnapshot());
}, BROADCAST_MS);

server.listen(PORT, () => {
  console.log(`VIRTUAL-LAB Server running on port ${PORT}`);
});