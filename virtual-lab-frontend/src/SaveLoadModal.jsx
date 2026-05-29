import { useState, useEffect, useCallback, useRef } from "react";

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

const MONO = "'Share Tech Mono', 'Courier New', monospace";

function NeonInput({ value, onChange, placeholder, type = "text", maxLength, style: sx = {} }) {
  const [focus, setFocus] = useState(false);
  return (
    <input
      type={type} value={value} placeholder={placeholder} maxLength={maxLength}
      onChange={e => onChange(e.target.value)}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={{
        background: T.panelDeep, border: `1px solid ${focus ? T.neonCyan : T.border}`,
        color: T.bodyText, padding: "7px 10px", borderRadius: 4, fontSize: 11,
        fontFamily: MONO, outline: "none", width: "100%",
        boxShadow: focus ? `0 0 10px ${T.neonCyan}33` : "none",
        transition: "all 0.15s", letterSpacing: "0.05em", ...sx,
      }}
    />
  );
}

function NeonTextarea({ value, onChange, placeholder, rows = 3, maxLength }) {
  const [focus, setFocus] = useState(false);
  return (
    <textarea
      value={value} placeholder={placeholder} maxLength={maxLength} rows={rows}
      onChange={e => onChange(e.target.value)}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={{
        background: T.panelDeep, border: `1px solid ${focus ? T.neonCyan : T.border}`,
        color: T.bodyText, padding: "7px 10px", borderRadius: 4, fontSize: 11,
        fontFamily: MONO, outline: "none", width: "100%", resize: "vertical",
        boxShadow: focus ? `0 0 10px ${T.neonCyan}33` : "none",
        transition: "all 0.15s", letterSpacing: "0.05em",
      }}
    />
  );
}

function NeonButton({ onClick, children, color = T.neonCyan, disabled = false, loading = false, type = "button" }) {
  const [hov, setHov] = useState(false);
  const active = (hov || loading) && !disabled;
  return (
    <button
      type={type} onClick={onClick} disabled={disabled || loading}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        background: active ? color + "22" : "transparent",
        border: `1px solid ${disabled ? T.border : active ? color : T.borderHi}`,
        color: disabled ? T.dimText : active ? color : T.bodyText,
        padding: "8px 18px", borderRadius: 4, fontSize: 11,
        fontFamily: MONO, letterSpacing: "0.16em", cursor: disabled || loading ? "not-allowed" : "pointer",
        transition: "all 0.15s", boxShadow: active ? `0 0 14px ${color}44` : "none",
        display: "flex", alignItems: "center", gap: 8,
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
      {children} {required && <span style={{ color: T.neonPink, marginLeft: 3 }}>*</span>}
    </div>
  );
}

function FormField({ label, required, children }) {
  return <div style={{ marginBottom: 14 }}><Label required={required}>{label}</Label>{children}</div>;
}

function StatusBadge({ type, message }) {
  const config = {
    error: { color: T.neonPink, icon: "✕" },
    success: { color: T.neonGreen, icon: "✓" },
    info: { color: T.neonCyan, icon: "ℹ" },
    loading: { color: T.neonYellow, icon: "…" },
  };
  const { color, icon } = config[type] ?? config.info;
  return (
    <div style={{
      background: color + "12", border: `1px solid ${color}44`, borderRadius: 4,
      padding: "7px 10px", fontSize: 10, fontFamily: MONO, color,
      display: "flex", alignItems: "center", gap: 8, letterSpacing: "0.08em",
    }}>
      <span style={{ flexShrink: 0 }}>{icon}</span>{message}
    </div>
  );
}

function TemplateCard({ template, onLoad, onDelete, loading }) {
  const [hov, setHov] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const date = new Date(template.updatedAt ?? template.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div
      onMouseEnter={() => setHov(true)} onMouseLeave={() => { setHov(false); setConfirmDelete(false); }}
      style={{
        background: hov ? T.neonCyan + "08" : T.panelDeep,
        border: `1px solid ${hov ? T.borderHi : T.border}`, borderRadius: 5, padding: "10px 12px",
        transition: "all 0.15s", display: "flex", gap: 12, alignItems: "flex-start",
      }}
    >
      <div style={{ width: 52, height: 36, borderRadius: 3, flexShrink: 0, background: T.border, border: `1px solid ${T.borderHi}`, overflow: "hidden" }}>
        {template.thumbnail ? <img src={template.thumbnail} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/> : null}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: T.neonCyan, fontWeight: 700, letterSpacing: "0.1em", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis" }}>{template.name}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Chip label={`${template.stats?.bodyCount ?? 0} bodies`} color={T.neonGreen}/>
          <Chip label={date} color={T.dimText}/>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5, flexShrink: 0 }}>
        <NeonButton onClick={() => onLoad(template)} color={T.neonGreen} loading={loading} disabled={loading}>LOAD</NeonButton>
        <NeonButton onClick={() => confirmDelete ? onDelete(template._id) : setConfirmDelete(true)} color={T.neonPink} disabled={loading}>{confirmDelete ? "CONFIRM" : "DEL"}</NeonButton>
      </div>
    </div>
  );
}

function Chip({ label, color }) {
  return <span style={{ fontSize: 7, letterSpacing: "0.12em", color, border: `1px solid ${color}44`, borderRadius: 3, padding: "1px 5px" }}>{label}</span>;
}

function TabBar({ tabs, active, onChange }) {
  return (
    <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, marginBottom: 16 }}>
      {tabs.map(tab => (
        <button key={tab.id} onClick={() => onChange(tab.id)} style={{
          background: "transparent", border: "none", borderBottom: `2px solid ${active === tab.id ? T.neonCyan : "transparent"}`,
          color: active === tab.id ? T.neonCyan : T.dimText, padding: "8px 16px", fontSize: 9, letterSpacing: "0.2em", cursor: "pointer", fontFamily: MONO,
        }}>{tab.label}</button>
      ))}
    </div>
  );
}

function SaveTab({ serverUrl, onSave, bodyCount, simParams, onSuccess }) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim()) return setStatus({ type: "error", message: "Enter name." });
    setLoading(true);
    try {
      let thumbnail = onSave ? await onSave(name, desc, tags) : null;
      const res = await fetch(`${serverUrl}/api/templates`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: desc.trim(), tags: tags.split(","), thumbnail, simParams, timestamp: Date.now() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error("Save failed");
      setStatus({ type: "success", message: "Saved!" });
      onSuccess?.();
    } catch (err) { setStatus({ type: "error", message: err.message }); } finally { setLoading(false); }
  };

  return (
    <div>
      <FormField label="TEMPLATE NAME" required><NeonInput value={name} onChange={setName} /></FormField>
      <FormField label="DESCRIPTION"><NeonTextarea value={desc} onChange={setDesc} /></FormField>
      <FormField label="TAGS"><NeonInput value={tags} onChange={setTags} /></FormField>
      {status && <div style={{ marginBottom: 12 }}><StatusBadge {...status}/></div>}
      <NeonButton onClick={handleSubmit} color={T.neonGreen} loading={loading}>SAVE</NeonButton>
    </div>
  );
}

function LoadTab({ serverUrl, onLoad }) {
  const [templates, setTemplates] = useState([]);
  const [loadingId, setLoadingId] = useState(null);

  const fetchTemplates = useCallback(async () => {
    const res = await fetch(`${serverUrl}/api/templates`);
    const json = await res.json();
    setTemplates(json.data || []);
  }, [serverUrl]);

  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {templates.map(t => <TemplateCard key={t._id} template={t} onLoad={onLoad} loading={loadingId === t._id} />)}
    </div>
  );
}

export default function SaveLoadModal({ isOpen, onClose, serverUrl, onSave, onLoad, bodyCount, simParams }) {
  const [tab, setTab] = useState("save");
  if (!isOpen) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(2,11,24,0.8)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: T.panel, border: `1px solid ${T.borderHi}`, borderRadius: 8, width: 540, padding: 20 }}>
        <TabBar tabs={[{id: "save", label: "SAVE"}, {id: "load", label: "LOAD"}]} active={tab} onChange={setTab} />
        {tab === "save" ? <SaveTab serverUrl={serverUrl} onSave={onSave} bodyCount={bodyCount} simParams={simParams} /> : <LoadTab serverUrl={serverUrl} onLoad={onLoad} />}
      </div>
    </div>
  );
}