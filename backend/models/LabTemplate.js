/**
 * models/LabTemplate.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Mongoose schema for a saved VIRTUAL-LAB room state.
 *
 * A LabTemplate captures a complete, replayable snapshot of the Matter.js
 * canvas: every dynamic body's geometry, physics properties, position,
 * velocity, and any PID-thruster configuration. It also persists the room's
 * global simulation parameters (gravity, canvas dimensions, target altitude)
 * so a loaded template looks identical regardless of the loading client's
 * current settings.
 *
 * Design decisions
 * ─────────────────────────────────────────────────────────────────────────────
 *  • Sub-documents (BodySnapshot, PidConfig) are embedded — not referenced —
 *    because a template is always read/written as a single atomic unit and
 *    bodies have no meaningful lifecycle outside their parent template.
 *
 *  • All numeric fields are typed Number with explicit min/max validators that
 *    mirror the server-side clamp() bounds so the DB is self-validating.
 *
 *  • The `slug` field is a URL-safe identifier auto-generated from the name.
 *    It carries a unique sparse index so two templates can share a null slug
 *    but not a duplicate string.
 *
 *  • `thumbnail` stores a base-64 PNG data-URI of a canvas snapshot captured
 *    at save time (optional, max ~64 KB after JPEG compression on the client).
 *
 *  • Version field enables optimistic concurrency if you add multi-user
 *    editing later — increment on every save, reject stale writes.
 */

"use strict";

const mongoose = require("mongoose");
const { Schema } = mongoose;

// ═════════════════════════════════════════════════════════════════════════════
//  Sub-schema: PID controller configuration (thrusters only)
// ═════════════════════════════════════════════════════════════════════════════
const PidConfigSchema = new Schema(
  {
    kp:        { type: Number, required: true, min: 0, max: 1,     default: 0.004   },
    ki:        { type: Number, required: true, min: 0, max: 0.1,   default: 0.00005 },
    kd:        { type: Number, required: true, min: 0, max: 1,     default: 0.006   },
    targetAlt: { type: Number, required: true, min: 0, max: 800,   default: 200     },
  },
  { _id: false }   // embedded — no separate ObjectId
);

// ═════════════════════════════════════════════════════════════════════════════
//  Sub-schema: A single Matter.js body snapshot
// ═════════════════════════════════════════════════════════════════════════════
const BodySnapshotSchema = new Schema(
  {
    // ── Identity ────────────────────────────────────────────────────────────
    serverId: {
      type:    Number,
      required: true,
      comment: "Server-assigned integer ID at the moment of saving.",
    },
    shape: {
      type:     String,
      required: true,
      enum:     ["circle", "rectangle", "thruster"],
    },

    // ── Transform ───────────────────────────────────────────────────────────
    x:     { type: Number, required: true },
    y:     { type: Number, required: true },
    angle: { type: Number, required: true, default: 0 }, // radians

    // ── Velocity (preserved so bodies resume motion on load) ────────────────
    vx:         { type: Number, default: 0 },
    vy:         { type: Number, default: 0 },
    angularVel: { type: Number, default: 0 },

    // ── Geometry ─────────────────────────────────────────────────────────────
    // Circles: radius only. Rectangles + thrusters: width × height.
    radius: {
      type: Number, min: 1, max: 300,
      default: null,
    },
    width:  {
      type: Number, min: 1, max: 600,
      default: null,
    },
    height: {
      type: Number, min: 1, max: 600,
      default: null,
    },

    // ── Physics properties ───────────────────────────────────────────────────
    mass:        { type: Number, required: true, min: 0.01, max: 1000, default: 1   },
    restitution: { type: Number, required: true, min: 0,    max: 1,    default: 0.5 },
    friction:    { type: Number, required: true, min: 0,    max: 1,    default: 0.1 },
    frictionAir: { type: Number,                 min: 0,    max: 1,    default: 0.01 },
    density:     { type: Number,                 min: 0,               default: null },

    // ── Appearance ───────────────────────────────────────────────────────────
    color: {
      type:    String,
      default: "#00F5FF",
      validate: {
        validator: (v) => /^#[0-9A-Fa-f]{3,8}$/.test(v),
        message:   "color must be a valid hex string",
      },
    },

    // ── Thruster-specific ────────────────────────────────────────────────────
    isThruster: { type: Boolean, default: false },
    pid:        { type: PidConfigSchema, default: null },

    // ── Flags ────────────────────────────────────────────────────────────────
    isStatic:  { type: Boolean, default: false },
    isSleeping:{ type: Boolean, default: false },
  },
  { _id: false }
);

// Validate geometry: a circle must have radius; a rect/thruster must have w+h.
BodySnapshotSchema.pre("validate", function () {
  if (this.shape === "circle" && !this.radius) {
    this.invalidate("radius", "radius is required for circle bodies");
  }
  if ((this.shape === "rectangle" || this.shape === "thruster") &&
      (this.width == null || this.height == null)) {
    this.invalidate("width", "width and height are required for rectangle/thruster bodies");
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  Sub-schema: Global simulation parameters
// ═════════════════════════════════════════════════════════════════════════════
const SimParamsSchema = new Schema(
  {
    gravityX:     { type: Number, default: 0   },
    gravityY:     { type: Number, default: 1   },
    canvasWidth:  { type: Number, default: 1280 },
    canvasHeight: { type: Number, default: 720  },
    restitution:  { type: Number, min: 0, max: 1, default: 0.55 },
    friction:     { type: Number, min: 0, max: 1, default: 0.1  },
    targetAlt:    { type: Number, min: 0, max: 800, default: 200 },
  },
  { _id: false }
);

// ═════════════════════════════════════════════════════════════════════════════
//  Root schema: LabTemplate
// ═════════════════════════════════════════════════════════════════════════════
const LabTemplateSchema = new Schema(
  {
    // ── Identity ─────────────────────────────────────────────────────────────
    name: {
      type:      String,
      required:  [true, "Template name is required"],
      trim:      true,
      minlength: [1,  "Name must be at least 1 character"],
      maxlength: [80, "Name must be at most 80 characters"],
    },
    slug: {
      type:   String,
      unique: true,
      sparse: true,   // allows multiple null slugs (un-named quick-saves)
      trim:   true,
      lowercase: true,
    },
    description: {
      type:      String,
      trim:      true,
      maxlength: [500, "Description must be at most 500 characters"],
      default:   "",
    },

    // ── Authorship ────────────────────────────────────────────────────────────
    createdBy: {
      type:    String,               // Socket ID or future user ID
      default: "anonymous",
      maxlength: 128,
    },
    tags: {
      type:    [String],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 10,
        message:   "At most 10 tags allowed",
      },
    },

    // ── Snapshot thumbnail (optional data-URI, capped at 100 KB) ─────────────
    thumbnail: {
      type:      String,
      default:   null,
      maxlength: 102_400,
    },

    // ── Simulation parameters ─────────────────────────────────────────────────
    simParams: {
      type:    SimParamsSchema,
      default: () => ({}),
    },

    // ── The actual body snapshots ─────────────────────────────────────────────
    bodies: {
      type:     [BodySnapshotSchema],
      default:  [],
      validate: {
        validator: (arr) => arr.length <= 200,
        message:   "A template may contain at most 200 bodies",
      },
    },

    // ── Statistics (read-only, computed at save time) ─────────────────────────
    stats: {
      bodyCount:     { type: Number, default: 0 },
      thrusterCount: { type: Number, default: 0 },
      savedAt:       { type: Date,   default: Date.now },
    },

    // ── Soft-delete & versioning ──────────────────────────────────────────────
    isDeleted: { type: Boolean, default: false, index: true },
    version:   { type: Number,  default: 1 },
  },
  {
    timestamps: true,          // adds createdAt + updatedAt automatically
    versionKey: "__v",
  }
);

// ─── Indexes ──────────────────────────────────────────────────────────────────
LabTemplateSchema.index({ createdAt: -1 });                 // list by newest
LabTemplateSchema.index({ name: "text", description: "text", tags: "text" }); // full-text search
LabTemplateSchema.index({ isDeleted: 1, createdAt: -1 });   // list non-deleted

// ─── Virtual: bodyCount shorthand ────────────────────────────────────────────
LabTemplateSchema.virtual("bodyCount").get(function () {
  return this.bodies.length;
});

// ─── Pre-save hooks ───────────────────────────────────────────────────────────

// 1. Auto-generate slug from name
LabTemplateSchema.pre("save", function (next) {
  if (this.isModified("name")) {
    const baseSlug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50); // Shorten to leave room for the timestamp
    
    // Add a timestamp to ensure uniqueness every single time
    this.slug = `${baseSlug}-${Date.now()}`;
  }
  next();
});

// 2. Recompute stats before every save
LabTemplateSchema.pre("save", function (next) {
  this.stats.bodyCount     = this.bodies.length;
  this.stats.thrusterCount = this.bodies.filter(b => b.isThruster).length;
  this.stats.savedAt       = new Date();
  next();
});

// 3. Increment version on every save after creation
LabTemplateSchema.pre("save", function (next) {
  if (!this.isNew) this.version += 1;
  next();
});

// ─── Instance methods ─────────────────────────────────────────────────────────

/**
 * Returns a lean summary object safe to send in list responses
 * (excludes the full bodies array for performance).
 */
LabTemplateSchema.methods.toSummary = function () {
  return {
    id:           this._id,
    name:         this.name,
    slug:         this.slug,
    description:  this.description,
    tags:         this.tags,
    thumbnail:    this.thumbnail,
    createdBy:    this.createdBy,
    stats:        this.stats,
    version:      this.version,
    createdAt:    this.createdAt,
    updatedAt:    this.updatedAt,
  };
};

// ─── Static methods ───────────────────────────────────────────────────────────

/**
 * Return the most recent N templates (summary only, no bodies array).
 */
LabTemplateSchema.statics.listRecent = function (limit = 20, skip = 0) {
  return this
    .find({ isDeleted: false })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .select("-bodies -thumbnail")   // omit heavy fields from list view
    .lean();
};

/**
 * Full-text search across name, description, and tags.
 */
LabTemplateSchema.statics.search = function (query, limit = 20) {
  return this
    .find({ $text: { $search: query }, isDeleted: false })
    .sort({ score: { $meta: "textScore" } })
    .limit(limit)
    .select("-bodies -thumbnail")
    .lean();
};

module.exports = mongoose.model("LabTemplate", LabTemplateSchema);
