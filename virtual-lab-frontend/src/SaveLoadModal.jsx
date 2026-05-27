/**
 * SaveLoadModal.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Neon-themed Save / Load modal for VIRTUAL-LAB.
 *
 * Props
 * ─────────────────────────────────────────────────────────────────────────────
 *  isOpen       boolean        — controls visibility
 *  onClose      () => void     — called when the modal should close
 *  serverUrl    string         — base URL of the Express server, e.g. "http://localhost:3001"
 *  onSave       (name, desc, tags) => void
 *                              — called BEFORE the POST so the parent can
 *                                capture a canvas thumbnail. Must return a
 *                                Promise<string|null> (data-URI or null).
 *  onLoad       (template) => void
 *                              — called with the full template object after
 *                                the server confirms the load. The parent
 *                                should clear its local engine and call
 *                                sync.announceClear() if needed.
 *  bodyCount    number         — shown in the save form so the user sees how
 *                                many bodies will be captured.
 *  simParams    object         — current simulation parameters to persist.
 *
 * Usage
 * ─────────────────────────────────────────────────────────────────────────────
 *  <SaveLoadModal
 *    isOpen={modalOpen}
 *    onClose={() => setModalOpen(false)}
 *    serverUrl="http://localhost:3001"
 *    onSave={async (name, desc, tags) => captureCanvasThumbnail()}
 *    onLoad={(tpl) => loadTemplate(tpl)}
 *    bodyCount={bodyCount}
 *    simParams={{ gravityY: 1, restitution: 0.55, friction: 0.1, targetAlt: 200 }}
 *  />
 */

import { useState, useEffect, useCallback, useRef } from "react";

// ─── Theme (mirrors VirtualLab.jsx) ───────────────────────────────────────────
const T = {
  navy:       "#020B18",
  panel:      "#061526",
  panelDeep:  "#040F1E",
  border:     "#0D2E4A",
  borderHi:   "#1A4A6B",
  neonCyan:   "#00F5FF",
  neonGreen:  "#00FF9C",
  neonPink:   "#FF2D9B",
  neonYellow: "#FFE600",
  neonOrange: "#FF6B35",
  neonPurple: "#A259FF",
  dimText:    "#4A7FA0",
  bodyText:   "#A8D4E8",
};

// ─── Mini design tokens ────────────────────────────────────────────────────────
const MONO = "'Share Tech Mono', 'Courier New', monospace";

// ═════════════════════════════════════════════════════════════════════════════
//  Shared atoms
// ═════════════════════════════════════════════════════════════════════════════

function NeonInput({ value, onChange, placeholder, type = "text", maxLength, style: sx = {} }) {
  const [focus, setFocus] = useState(false);
  return (
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      maxLength={maxLength}
      onChange={e => onChange(e.target.value)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        background:  T.panelDeep,
        border:      `1px solid ${focus ? T.neonCyan : T.border}`,
        color:       T.bodyText,
        padding:     "7px 10px",
        borderRadius: 4,
        fontSize:    11,
        fontFamily:  MONO,
        outline:     "none",
        width:       "100%",
        boxShadow:   focus ? `0 0 10px ${T.neonCyan}33` : "none",
        transition:  "all 0.15s",
        letterSpacing: "0.05em",
        ...sx,
      }}
    />
  );
}

function NeonTextarea({ value, onChange, placeholder, rows = 3, maxLength }) {
  const [focus, setFocus] = useState(false);
  return (
    <textarea
      value={value}
      placeholder={placeholder}
      maxLength={maxLength}
      rows={rows}
      onChange={e => onChange(e.target.value)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        background:   T.panelDeep,
        border:       `1px solid ${focus ? T.neonCyan : T.border}`,
        color:        T.bodyText,
        padding:      "7px 10px",
        borderRadius: 4,
        fontSize:     11,
        fontFamily:   MONO,
        outline:      "none",
        width:        "100%",
        resize:       "vertical",
        boxShadow:    focus ? `0 0 10px ${T.neonCyan}33` : "none",
        transition:   "all 0.15s",
        letterSpacing: "0.05em",
      }}
    />
  );
}

function NeonButton({ onClick, children, color = T.neonCyan, disabled = false, loading = false, type = "button" }) {
  const [hov, setHov] = useState(false);
  const active = (hov || loading) && !disabled;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background:   active ? color + "22" : "transparent",
        border:       `1px solid ${disabled ? T.border : active ? color : T.borderHi}`,
        color:        disabled ? T.dimText : active ? color : T.bodyText,
        padding:      "8px 18px",
        borderRadius: 4,
        fontSize:     11,
        fontFamily:   MONO,
        letterSpacing: "0.16em",
        cursor:       disabled || loading ? "not-allowed" : "pointer",
        transition:   "all 0.15s",
        boxShadow:    active ? `0 0 14px ${color}44` : "none",
        display:      "flex",
        alignItems:   "center",
        gap:          8,
      }}
    >
      {loading && <Spinner size={10} color={color} />}
      {children}
    </button>
  );
}

function Spinner({ size = 12, color = T.neonCyan }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" style={{ animation: "vlabSpin 0.8s linear infinite" }}>
      <circle cx="6" cy="6" r="4.5" fill="none" stroke={color + "44"} strokeWidth="1.5"/>
      <path d="M6 1.5 A4.5 4.5 0 0 1 10.5 6" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}

function Label({ children, required }) {
  return (
    <div style={{ fontSize: 8, letterSpacing: "0.2em", color: T.dimText, marginBottom: 5 }}>
      {children}
      {required && <span style={{ color: T.neonPink, marginLeft: 3 }}>*</span>}
    </div>
  );
}

function FormField({ label, required, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <Label required={required}>{label}</Label>
      {children}
    </div>
  );
}

function Divider({ label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0 12px" }}>
      <div style={{ flex: 1, height: 1, background: T.border }}/>
      {label && <span style={{ fontSize: 8, letterSpacing: "0.2em", color: T.dimText }}>{label}</span>}
      <div style={{ flex: 1, height: 1, background: T.border }}/>
    </div>
  );
}

function StatusBadge({ type, message }) {
  const config = {
    error:   { color: T.neonPink,   icon: "✕" },
    success: { color: T.neonGreen,  icon: "✓" },
    info:    { color: T.neonCyan,   icon: "ℹ" },
    loading: { color: T.neonYellow, icon: "…" },
  };
  const { color, icon } = config[type] ?? config.info;
  return (
    <div style={{
      background:   color + "12",
      border:       `1px solid ${color}44`,
      borderRadius: 4,
      padding:      "7px 10px",
      fontSize:     10,
      fontFamily:   MONO,
      color,
      display:      "flex",
      alignItems:   "center",
      gap:          8,
      letterSpacing: "0.08em",
    }}>
      <span style={{ flexShrink: 0 }}>{icon}</span>
      {message}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  TemplateCard — one row in the Load list
// ═════════════════════════════════════════════════════════════════════════════
function TemplateCard({ template, onLoad, onDelete, loading }) {
  const [hov, setHov] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const date = new Date(template.updatedAt ?? template.createdAt).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setConfirmDelete(false); }}
      style={{
        background:   hov ? T.neonCyan + "08" : T.panelDeep,
        border:       `1px solid ${hov ? T.borderHi : T.border}`,
        borderRadius: 5,
        padding:      "10px 12px",
        transition:   "all 0.15s",
        display:      "flex",
        gap:          12,
        alignItems:   "flex-start",
      }}
    >
      {/* Thumbnail or placeholder */}
      <div style={{
        width: 52, height: 36, borderRadius: 3, flexShrink: 0,
        background: T.border,
        border: `1px solid ${T.borderHi}`,
        overflow: "hidden",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {template.thumbnail
          ? <img src={template.thumbnail} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/>
          : <svg width="20" height="20" viewBox="0 0 20 20">
              <rect x="3" y="3" width="14" height="14" rx="2" fill="none" stroke={T.dimText} strokeWidth="1"/>
              <circle cx="7" cy="7" r="1.5" fill={T.dimText}/>
              <rect x="7" y="11" width="6" height="5" rx="1" fill={T.dimText} opacity="0.5"/>
            </svg>
        }
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: T.neonCyan, fontWeight: 700,
          letterSpacing: "0.1em", marginBottom: 3, whiteSpace: "nowrap",
          overflow: "hidden", textOverflow: "ellipsis" }}>
          {template.name}
        </div>
        {template.description && (
          <div style={{ fontSize: 8, color: T.dimText, marginBottom: 4,
            whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {template.description}
          </div>
        )}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Chip label={`${template.stats?.bodyCount ?? 0} bodies`} color={T.neonGreen}/>
          {(template.stats?.thrusterCount ?? 0) > 0 && (
            <Chip label={`${template.stats.thrusterCount} PID`} color={T.neonYellow}/>
          )}
          <Chip label={date} color={T.dimText}/>
          <Chip label={`v${template.version ?? 1}`} color={T.dimText}/>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: "flex", flexDirection: "column", gap: 5, flexShrink: 0 }}>
        <NeonButton onClick={() => onLoad(template)} color={T.neonGreen} loading={loading} disabled={loading}>
          LOAD
        </NeonButton>
        {confirmDelete ? (
          <NeonButton onClick={() => onDelete(template._id)} color={T.neonPink} disabled={loading}>
            CONFIRM
          </NeonButton>
        ) : (
          <NeonButton onClick={() => setConfirmDelete(true)} color={T.neonPink} disabled={loading}>
            DEL
          </NeonButton>
        )}
      </div>
    </div>
  );
}

function Chip({ label, color }) {
  return (
    <span style={{
      fontSize: 7, letterSpacing: "0.12em", color,
      border: `1px solid ${color}44`, borderRadius: 3,
      padding: "1px 5px", whiteSpace: "nowrap",
    }}>
      {label}
    </span>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Tab bar
// ═════════════════════════════════════════════════════════════════════════════
function TabBar({ tabs, active, onChange }) {
  return (
    <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, marginBottom: 16 }}>
      {tabs.map(tab => {
        const on = active === tab.id;
        return (
          <button key={tab.id} onClick={() => onChange(tab.id)} style={{
            background:  "transparent",
            border:      "none",
            borderBottom: `2px solid ${on ? T.neonCyan : "transparent"}`,
            color:       on ? T.neonCyan : T.dimText,
            padding:     "8px 16px",
            fontSize:    9,
            letterSpacing: "0.2em",
            cursor:      "pointer",
            transition:  "all 0.15s",
            fontFamily:  MONO,
          }}>
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Save Tab
// ═════════════════════════════════════════════════════════════════════════════
function SaveTab({ serverUrl, onSave, bodyCount, simParams, onSuccess }) {
  const [name,    setName]    = useState("");
  const [desc,    setDesc]    = useState("");
  const [tags,    setTags]    = useState("");
  const [status,  setStatus]  = useState(null); // { type, message }
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim()) {
      setStatus({ type: "error", message: "Please enter a template name." });
      return;
    }
    setLoading(true);
    setStatus({ type: "loading", message: "Capturing canvas state…" });

    try {
      // Ask parent to capture a thumbnail (optional)
      let thumbnail = null;
      if (typeof onSave === "function") {
        thumbnail = await onSave(name, desc, tags);
      }

      setStatus({ type: "loading", message: "Saving to database…" });

      const tagArr = tags.split(",").map(t => t.trim()).filter(Boolean).slice(0, 10);

      // Inside SaveTab component (around line 369)
const res = await fetch(`${serverUrl}/api/templates`, {
  method:  "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name:        name.trim(),
    description: desc.trim(),
    tags:        tagArr,
    thumbnail,
    simParams:   simParams ?? {},
    createdBy:   "client",
    // ADD THIS LINE TO ENSURE UNIQUENESS
    timestamp:   Date.now() 
  }),
});

      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Save failed");

      setStatus({ type: "success", message: `${json.message} — "${json.data.name}"` });
      setName(""); setDesc(""); setTags("");
      onSuccess?.();
    } catch (err) {
      setStatus({ type: "error", message: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Body count preview */}
      <div style={{
        background: T.neonGreen + "0D",
        border: `1px solid ${T.neonGreen}33`,
        borderRadius: 4, padding: "8px 12px", marginBottom: 16,
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <span style={{ fontSize: 9, color: T.dimText, letterSpacing: "0.14em" }}>
          BODIES IN CURRENT ROOM
        </span>
        <span style={{ fontSize: 18, color: T.neonGreen, fontWeight: 700, fontFamily: MONO }}>
          {bodyCount}
        </span>
      </div>

      <FormField label="TEMPLATE NAME" required>
        <NeonInput value={name} onChange={setName} placeholder="My Bouncy Simulation"
          maxLength={80}/>
      </FormField>

      <FormField label="DESCRIPTION">
        <NeonTextarea value={desc} onChange={setDesc}
          placeholder="Describe what makes this room interesting…"
          maxLength={500} rows={2}/>
      </FormField>

      <FormField label="TAGS  (comma-separated)">
        <NeonInput value={tags} onChange={setTags}
          placeholder="gravity, PID, thruster"
          maxLength={200}/>
      </FormField>

      {status && <div style={{ marginBottom: 12 }}><StatusBadge {...status}/></div>}

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <NeonButton onClick={handleSubmit} color={T.neonGreen} loading={loading} disabled={bodyCount === 0}>
          SAVE TEMPLATE
        </NeonButton>
      </div>

      {bodyCount === 0 && (
        <div style={{ fontSize: 8, color: T.dimText, textAlign: "center",
          marginTop: 8, letterSpacing: "0.12em" }}>
          SPAWN SOME BODIES BEFORE SAVING
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Load Tab
// ═════════════════════════════════════════════════════════════════════════════
function LoadTab({ serverUrl, onLoad }) {
  const [templates, setTemplates] = useState([]);
  const [fetching,  setFetching]  = useState(false);
  const [loadingId, setLoadingId] = useState(null);
  const [status,    setStatus]    = useState(null);
  const [search,    setSearch]    = useState("");
  const [merge,     setMerge]     = useState(false);
  const debounceRef = useRef(null);

  const fetchTemplates = useCallback(async (q = "") => {
    setFetching(true);
    setStatus(null);
    try {
      const url = q
        ? `${serverUrl}/api/templates/search?q=${encodeURIComponent(q)}`
        : `${serverUrl}/api/templates?limit=30`;
      const res  = await fetch(url);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Fetch failed");
      setTemplates(json.data ?? []);
    } catch (err) {
      setStatus({ type: "error", message: err.message });
      setTemplates([]);
    } finally {
      setFetching(false);
    }
  }, [serverUrl]);

  // Fetch on mount
  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  // Debounced search
  const handleSearchChange = (val) => {
    setSearch(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchTemplates(val), 400);
  };

  const handleLoad = async (template) => {
    setLoadingId(template._id);
    setStatus({ type: "loading", message: `Loading "${template.name}"…` });
    try {
      const res  = await fetch(`${serverUrl}/api/templates/${template._id}/load`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merge }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Load failed");

      setStatus({ type: "success", message: json.message });
      onLoad?.({ ...template, loadResult: json.data });
    } catch (err) {
      setStatus({ type: "error", message: err.message });
    } finally {
      setLoadingId(null);
    }
  };

  const handleDelete = async (id) => {
    try {
      const res  = await fetch(`${serverUrl}/api/templates/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Delete failed");
      setTemplates(prev => prev.filter(t => t._id !== id));
      setStatus({ type: "success", message: json.message });
    } catch (err) {
      setStatus({ type: "error", message: err.message });
    }
  };

  return (
    <div>
      {/* Search + reload row */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <NeonInput
          value={search}
          onChange={handleSearchChange}
          placeholder="Search templates…"
          style={{ flex: 1 }}
        />
        <NeonButton onClick={() => fetchTemplates(search)} color={T.neonCyan} loading={fetching}>
          {fetching ? "" : "↻"}
        </NeonButton>
      </div>

      {/* Merge toggle */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <div
          onClick={() => setMerge(m => !m)}
          style={{
            width: 32, height: 16, borderRadius: 8,
            background: merge ? T.neonYellow + "44" : T.border,
            border: `1px solid ${merge ? T.neonYellow : T.borderHi}`,
            cursor: "pointer", position: "relative", transition: "all 0.2s",
            boxShadow: merge ? `0 0 8px ${T.neonYellow}44` : "none",
          }}
        >
          <div style={{
            position: "absolute", top: 2,
            left: merge ? 16 : 2,
            width: 10, height: 10, borderRadius: "50%",
            background: merge ? T.neonYellow : T.dimText,
            transition: "all 0.2s",
          }}/>
        </div>
        <span style={{ fontSize: 9, color: merge ? T.neonYellow : T.dimText, letterSpacing: "0.14em" }}>
          {merge ? "MERGE MODE — append to current room" : "REPLACE MODE — clear room before loading"}
        </span>
      </div>

      {status && <div style={{ marginBottom: 10 }}><StatusBadge {...status}/></div>}

      {/* Template list */}
      {fetching && !templates.length ? (
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          <Spinner size={20} color={T.neonCyan}/>
        </div>
      ) : templates.length === 0 ? (
        <div style={{ textAlign: "center", padding: "24px 0",
          fontSize: 9, color: T.dimText, letterSpacing: "0.16em" }}>
          {search ? "NO TEMPLATES MATCH YOUR SEARCH" : "NO SAVED TEMPLATES YET"}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto" }}>
          {templates.map(t => (
            <TemplateCard
              key={t._id}
              template={t}
              onLoad={handleLoad}
              onDelete={handleDelete}
              loading={loadingId === t._id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Root Modal
// ═════════════════════════════════════════════════════════════════════════════
export default function SaveLoadModal({
  isOpen,
  onClose,
  serverUrl = "http://localhost:3001",
  onSave,
  onLoad,
  bodyCount  = 0,
  simParams  = {},
}) {
  const [tab, setTab] = useState("save");
  const [refreshKey, setRefreshKey] = useState(0);
  const overlayRef = useRef(null);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  // Close on backdrop click
  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      <style>{`
        @keyframes vlabSpin { to { transform: rotate(360deg); } }
        @keyframes vlabFadeIn {
          from { opacity: 0; transform: translateY(-12px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)     scale(1);    }
        }
      `}</style>

      {/* Overlay */}
      <div
        ref={overlayRef}
        onClick={handleOverlayClick}
        style={{
          position: "fixed", inset: 0, zIndex: 1000,
          background: "rgba(2,11,24,0.82)",
          backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
      >
        {/* Modal shell */}
        <div style={{
          background:   T.panel,
          border:       `1px solid ${T.borderHi}`,
          borderRadius: 8,
          width:        540,
          maxWidth:     "94vw",
          maxHeight:    "90vh",
          display:      "flex",
          flexDirection: "column",
          boxShadow:    `0 0 60px ${T.neonCyan}18, 0 24px 80px rgba(0,0,0,0.6)`,
          animation:    "vlabFadeIn 0.2s ease",
          overflow:     "hidden",
          fontFamily:   MONO,
        }}>

          {/* ── Header ── */}
          <div style={{
            padding:      "14px 18px",
            borderBottom: `1px solid ${T.border}`,
            display:      "flex",
            alignItems:   "center",
            justifyContent: "space-between",
            flexShrink:   0,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {/* Icon */}
              <div style={{
                width: 26, height: 26,
                border: `1.5px solid ${T.neonCyan}`,
                borderRadius: 5,
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: `0 0 10px ${T.neonCyan}44`,
              }}>
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 2h8v8H2z" stroke={T.neonCyan} strokeWidth="1.2" strokeLinejoin="round"/>
                  <path d="M4 2v3h4V2" stroke={T.neonCyan} strokeWidth="1.2" strokeLinejoin="round"/>
                  <path d="M3 7h2M3 9h4" stroke={T.neonCyan} strokeWidth="1.2" strokeLinecap="round"/>
                </svg>
              </div>
              <div>
                <div style={{ fontSize: 12, color: T.neonCyan, letterSpacing: "0.18em", fontWeight: 700 }}>
                  LAB TEMPLATES
                </div>
                <div style={{ fontSize: 7, color: T.dimText, letterSpacing: "0.16em", marginTop: 1 }}>
                  SAVE · LOAD · MANAGE ROOM STATES
                </div>
              </div>
            </div>

            {/* Close */}
            <button onClick={onClose} style={{
              background: "transparent", border: "none",
              color: T.dimText, cursor: "pointer", fontSize: 16, lineHeight: 1,
              padding: 4, borderRadius: 3, transition: "color 0.15s",
            }}
              onMouseEnter={e => e.currentTarget.style.color = T.neonPink}
              onMouseLeave={e => e.currentTarget.style.color = T.dimText}
            >✕</button>
          </div>

          {/* ── Tab bar + content ── */}
          <div style={{ padding: "16px 18px 18px", overflowY: "auto", flex: 1 }}>
            <TabBar
              tabs={[
                { id: "save", label: "⊕ SAVE CURRENT STATE" },
                { id: "load", label: "↓ LOAD TEMPLATE" },
              ]}
              active={tab}
              onChange={setTab}
            />

            {tab === "save" && (
              <SaveTab
                serverUrl={serverUrl}
                onSave={onSave}
                bodyCount={bodyCount}
                simParams={simParams}
                onSuccess={() => {
                  setRefreshKey(k => k + 1);
                  // Switch to load tab so user sees their save
                  setTimeout(() => setTab("load"), 900);
                }}
              />
            )}

            {tab === "load" && (
              <LoadTab
                key={refreshKey}
                serverUrl={serverUrl}
                onLoad={(tpl) => {
                  onLoad?.(tpl);
                  onClose();
                }}
              />
            )}
          </div>

          {/* ── Footer ── */}
          <div style={{
            borderTop:  `1px solid ${T.border}`,
            padding:    "8px 18px",
            display:    "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexShrink: 0,
          }}>
            <span style={{ fontSize: 7, color: T.dimText, letterSpacing: "0.14em" }}>
              VIRTUAL-LAB · PERSISTENCE LAYER · MONGODB + MONGOOSE
            </span>
            <span style={{ fontSize: 7, color: T.borderHi, letterSpacing: "0.1em" }}>
              ESC TO CLOSE
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
