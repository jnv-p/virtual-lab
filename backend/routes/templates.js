/**
 * routes/templates.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Express router — Lab Template persistence API
 *
 * Mount in server.js:
 *   const templateRoutes = require("./routes/templates");
 *   app.use("/api/templates", templateRoutes(io, state));
 *
 * Endpoints
 * ─────────────────────────────────────────────────────────────────────────────
 *  GET  /api/templates              List recent templates (paginated, no bodies)
 *  GET  /api/templates/search       Full-text search
 *  GET  /api/templates/:id          Fetch one template (full, including bodies)
 *  POST /api/templates              Save current room state as a new template
 *  POST /api/templates/:id/load     Load a template into the live room
 *  POST /api/templates/:id/fork     Duplicate a template under a new name
 *  PATCH /api/templates/:id         Update metadata only (name, description, tags)
 *  DELETE /api/templates/:id        Soft-delete a template
 */

"use strict";

const express      = require("express");
const mongoose     = require("mongoose");
const LabTemplate  = require("../models/LabTemplate");

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Send a structured JSON error */
function fail(res, status, message, detail) {
  return res.status(status).json({ ok: false, error: message, detail: detail ?? null });
}

/** Clamp a number into [lo, hi] */
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/** Convert a live ServerBody (from state.bodies Map) into a BodySnapshot POJO */
function serverBodyToSnapshot(b) {
  return {
    serverId:    b.id,
    shape:       b.shape,
    x:           b.x,
    y:           b.y,
    angle:       b.angle       ?? 0,
    vx:          b.vx          ?? 0,
    vy:          b.vy          ?? 0,
    angularVel:  b.angularVel  ?? 0,
    radius:      b.radius      ?? null,
    width:       b.width       ?? null,
    height:      b.height      ?? null,
    mass:        b.mass        ?? 1,
    restitution: b.restitution ?? 0.5,
    friction:    b.friction    ?? 0.1,
    frictionAir: b.frictionAir ?? 0.01,
    density:     b.density     ?? null,
    color:       b.color       ?? "#00F5FF",
    isThruster:  b.isThruster  ?? false,
    pid: b.isThruster ? {
      kp:        b.pidKp        ?? 0.004,
      ki:        b.pidKi        ?? 0.00005,
      kd:        b.pidKd        ?? 0.006,
      targetAlt: b.targetAlt    ?? 200,
    } : null,
    isStatic:   b.isStatic    ?? false,
    isSleeping: b.isSleeping  ?? false,
  };
}

/**
 * Convert a saved BodySnapshot back into the ServerBody shape
 * expected by the live state Map.  Assigns a fresh server ID.
 */
function snapshotToServerBody(snap, nextId) {
  return {
    id:          nextId(),
    clientId:    "template-load",
    shape:       snap.shape,
    x:           snap.x,
    y:           snap.y,
    angle:       snap.angle       ?? 0,
    vx:          snap.vx          ?? 0,
    vy:          snap.vy          ?? 0,
    angularVel:  snap.angularVel  ?? 0,
    radius:      snap.radius,
    width:       snap.width,
    height:      snap.height,
    mass:        snap.mass        ?? 1,
    restitution: snap.restitution ?? 0.5,
    friction:    snap.friction    ?? 0.1,
    frictionAir: snap.frictionAir ?? 0.01,
    density:     snap.density,
    color:       snap.color       ?? "#00F5FF",
    isThruster:  snap.isThruster  ?? false,
    pidKp:       snap.pid?.kp        ?? 0.004,
    pidKi:       snap.pid?.ki        ?? 0.00005,
    pidKd:       snap.pid?.kd        ?? 0.006,
    targetAlt:   snap.pid?.targetAlt ?? 200,
    isStatic:    snap.isStatic    ?? false,
    isSleeping:  snap.isSleeping  ?? false,
    lastSeen:    Date.now(),
  };
}

/** Validate MongoDB ObjectId param */
function validId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// ═════════════════════════════════════════════════════════════════════════════
//  Router factory
//  Receives the Socket.io server (io) and the shared authoritative state
//  object so routes can read/write the live room.
// ═════════════════════════════════════════════════════════════════════════════

module.exports = function templateRoutes(io, state) {
  const router = express.Router();

  // ── Middleware: request logger ───────────────────────────────────────────
  router.use((req, _res, next) => {
    console.log(`[api] ${req.method} ${req.path}`);
    next();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  GET /api/templates
  //  List recent templates — paginated, bodies array excluded for speed.
  // ═══════════════════════════════════════════════════════════════════════════
  router.get("/", async (req, res) => {
    try {
      const limit = clamp(parseInt(req.query.limit ?? "20", 10), 1, 100);
      const skip  = clamp(parseInt(req.query.skip  ?? "0",  10), 0, 100_000);

      const [templates, total] = await Promise.all([
        LabTemplate.listRecent(limit, skip),
        LabTemplate.countDocuments({ isDeleted: false }),
      ]);

      res.json({
        ok: true,
        data: templates,
        pagination: { limit, skip, total },
      });
    } catch (err) {
      console.error("[api] GET / error:", err);
      fail(res, 500, "Failed to list templates", err.message);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  GET /api/templates/search?q=<query>
  // ═══════════════════════════════════════════════════════════════════════════
  router.get("/search", async (req, res) => {
    const q = (req.query.q ?? "").trim();
    if (!q) return fail(res, 400, "Query parameter 'q' is required");

    try {
      const results = await LabTemplate.search(q);
      res.json({ ok: true, data: results });
    } catch (err) {
      console.error("[api] GET /search error:", err);
      fail(res, 500, "Search failed", err.message);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  GET /api/templates/:id
  //  Fetch a single template — full bodies array included.
  // ═══════════════════════════════════════════════════════════════════════════
  router.get("/:id", async (req, res) => {
    const { id } = req.params;
    if (!validId(id)) return fail(res, 400, "Invalid template ID");

    try {
      const template = await LabTemplate.findOne({ _id: id, isDeleted: false });
      if (!template) return fail(res, 404, "Template not found");

      res.json({ ok: true, data: template.toObject({ virtuals: true }) });
    } catch (err) {
      console.error("[api] GET /:id error:", err);
      fail(res, 500, "Failed to fetch template", err.message);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  POST /api/templates
  //  Capture the current live room state and persist it.
  //
  //  Body (JSON):
  //  {
  //    name:        string   (required)
  //    description: string   (optional)
  //    tags:        string[] (optional)
  //    thumbnail:   string   (optional — base-64 data-URI)
  //    simParams:   object   (optional — current sim settings from client)
  //    createdBy:   string   (optional — socket ID or user handle)
  //  }
  // ═══════════════════════════════════════════════════════════════════════════
  router.post("/", async (req, res) => {
    const { name, description, tags, thumbnail, simParams, createdBy } = req.body ?? {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return fail(res, 400, "Field 'name' is required");
    }

    // Snapshot every non-static body currently in the live room
    const bodySnapshots = [];
    for (const b of state.bodies.values()) {
      if (!b.isStatic) bodySnapshots.push(serverBodyToSnapshot(b));
    }

    try {
      const template = new LabTemplate({
        name:        name.trim().slice(0, 80),
        description: (description ?? "").slice(0, 500),
        tags:        Array.isArray(tags) ? tags.slice(0, 10).map(t => String(t).slice(0, 30)) : [],
        thumbnail:   thumbnail ? String(thumbnail).slice(0, 102_400) : null,
        createdBy:   (createdBy ?? "anonymous").slice(0, 128),
        simParams:   {
          gravityX:     simParams?.gravityX     ?? 0,
          gravityY:     simParams?.gravityY     ?? 1,
          canvasWidth:  simParams?.canvasWidth  ?? 1280,
          canvasHeight: simParams?.canvasHeight ?? 720,
          restitution:  simParams?.restitution  ?? 0.55,
          friction:     simParams?.friction     ?? 0.1,
          targetAlt:    simParams?.targetAlt    ?? 200,
        },
        bodies: bodySnapshots,
      });

      await template.save();

      console.log(
        `[api] template saved: "${template.name}" ` +
        `id=${template._id} bodies=${bodySnapshots.length}`
      );

      res.status(201).json({
        ok:   true,
        data: template.toSummary(),
        message: `Saved ${bodySnapshots.length} bod${bodySnapshots.length !== 1 ? "ies" : "y"}`,
      });
    } catch (err) {
      if (err.name === "ValidationError") return fail(res, 422, "Validation failed", err.message);
      console.error("[api] POST / error:", err);
      fail(res, 500, "Failed to save template", err.message);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  POST /api/templates/:id/load
  //  Load a saved template into the live room.
  //
  //  Strategy:
  //   1. Fetch template from DB.
  //   2. Clear the current live room (optional if ?merge=true is passed).
  //   3. Deserialise each saved body back into state.bodies with fresh IDs.
  //   4. Emit world:cleared (if clearing) + world:init to all connected clients
  //      so every peer's Matter.js engine rehydrates.
  //
  //  Body (JSON):
  //  { merge: boolean }  — if true, append bodies without clearing first.
  // ═══════════════════════════════════════════════════════════════════════════
  router.post("/:id/load", async (req, res) => {
    const { id }    = req.params;
    const merge     = req.body?.merge === true;

    if (!validId(id)) return fail(res, 400, "Invalid template ID");

    try {
      const template = await LabTemplate.findOne({ _id: id, isDeleted: false });
      if (!template) return fail(res, 404, "Template not found");

      // ── Optionally clear live room ────────────────────────────────────────
      if (!merge) {
        state.bodies.clear();
        for (const c of state.clients.values()) c.bodyIds.clear();
        io.emit("world:cleared", { by: "template-load", templateId: id });
      }

      // ── Deserialise saved bodies into live state ───────────────────────────
      const loadedIds = [];
      for (const snap of template.bodies) {
        const liveBody = snapshotToServerBody(snap, () => {
          const newId = state.nextId++;
          return newId;
        });
        state.bodies.set(liveBody.id, liveBody);
        loadedIds.push(liveBody.id);
      }

      // ── Restore simParams if not merging ──────────────────────────────────
      const sp = template.simParams ?? {};

      // ── Tell all clients to reinitialise ──────────────────────────────────
      const worldInitPayload = {
        tick:   state.tick,
        bodies: [...state.bodies.values()].map(b => ({
          id:          b.id,
          clientId:    b.clientId,
          shape:       b.shape,
          x:           b.x,
          y:           b.y,
          angle:       b.angle,
          vx:          b.vx,
          vy:          b.vy,
          angularVel:  b.angularVel,
          mass:        b.mass,
          restitution: b.restitution,
          friction:    b.friction,
          radius:      b.radius,
          width:       b.width,
          height:      b.height,
          color:       b.color,
          isThruster:  b.isThruster,
          targetAlt:   b.targetAlt,
        })),
        simParams: merge ? null : {
          gravityX:    sp.gravityX    ?? 0,
          gravityY:    sp.gravityY    ?? 1,
          restitution: sp.restitution ?? 0.55,
          friction:    sp.friction    ?? 0.1,
          targetAlt:   sp.targetAlt   ?? 200,
        },
        source: {
          type:         "template-load",
          templateId:   String(template._id),
          templateName: template.name,
          merge,
        },
      };

      io.emit("world:init", worldInitPayload);

      console.log(
        `[api] template loaded: "${template.name}" ` +
        `id=${id} bodies=${template.bodies.length} merge=${merge}`
      );

      res.json({
        ok:   true,
        message: `Loaded "${template.name}" — ${template.bodies.length} bod${template.bodies.length !== 1 ? "ies" : "y"}`,
        data: {
          templateId:   String(template._id),
          templateName: template.name,
          bodyCount:    template.bodies.length,
          loadedIds,
          simParams:    merge ? null : sp,
        },
      });
    } catch (err) {
      console.error("[api] POST /:id/load error:", err);
      fail(res, 500, "Failed to load template", err.message);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  POST /api/templates/:id/fork
  //  Duplicate a template under a new name.
  // ═══════════════════════════════════════════════════════════════════════════
  router.post("/:id/fork", async (req, res) => {
    const { id }   = req.params;
    const newName  = (req.body?.name ?? "").trim();
    if (!validId(id))  return fail(res, 400, "Invalid template ID");
    if (!newName)       return fail(res, 400, "Field 'name' is required for the fork");

    try {
      const original = await LabTemplate.findOne({ _id: id, isDeleted: false });
      if (!original) return fail(res, 404, "Template not found");

      const fork = new LabTemplate({
        ...original.toObject(),
        _id:       new mongoose.Types.ObjectId(),
        name:      newName.slice(0, 80),
        slug:      undefined,   // will be auto-generated
        version:   1,
        createdBy: req.body?.createdBy ?? "anonymous",
      });
      fork.isNew = true;
      await fork.save();

      res.status(201).json({ ok: true, data: fork.toSummary() });
    } catch (err) {
      console.error("[api] POST /:id/fork error:", err);
      fail(res, 500, "Failed to fork template", err.message);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  PATCH /api/templates/:id
  //  Update metadata only (name, description, tags). Does not touch bodies.
  // ═══════════════════════════════════════════════════════════════════════════
  router.patch("/:id", async (req, res) => {
    const { id } = req.params;
    if (!validId(id)) return fail(res, 400, "Invalid template ID");

    const allowed = ["name", "description", "tags", "thumbnail"];
    const updates = {};
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) updates[key] = req.body[key];
    }

    try {
      const template = await LabTemplate.findOneAndUpdate(
        { _id: id, isDeleted: false },
        { $set: updates, $inc: { version: 1 } },
        { new: true, runValidators: true }
      );
      if (!template) return fail(res, 404, "Template not found");

      res.json({ ok: true, data: template.toSummary() });
    } catch (err) {
      if (err.name === "ValidationError") return fail(res, 422, "Validation failed", err.message);
      fail(res, 500, "Failed to update template", err.message);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  DELETE /api/templates/:id  (soft delete)
  // ═══════════════════════════════════════════════════════════════════════════
  router.delete("/:id", async (req, res) => {
    const { id } = req.params;
    if (!validId(id)) return fail(res, 400, "Invalid template ID");

    try {
      const template = await LabTemplate.findOneAndUpdate(
        { _id: id, isDeleted: false },
        { $set: { isDeleted: true } },
        { new: true }
      );
      if (!template) return fail(res, 404, "Template not found");

      res.json({ ok: true, message: `Template "${template.name}" deleted` });
    } catch (err) {
      fail(res, 500, "Failed to delete template", err.message);
    }
  });

  return router;
};
