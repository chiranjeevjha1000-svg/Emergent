import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Clock, CheckCircle2, TrendingUp, Filter } from "lucide-react";
import { api, statusLabel, priorityClass, fmtTime, CATEGORIES, slaInfo } from "../lib/api";
import Shell from "./Shell";

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [wos, setWos] = useState([]);
  const [ytd, setYtd] = useState(null);
  const [filter, setFilter] = useState("All");
  const [catFilter, setCatFilter] = useState("All");

  const load = async () => {
    const [s, w, y] = await Promise.all([api.get("/stats"), api.get("/work-orders"), api.get("/vendors/ytd")]);
    setStats(s.data); setWos(w.data); setYtd(y.data);
  };
  useEffect(() => { load(); }, []);

  const filtered = wos.filter(w => {
    if (filter === "Open" && w.status === "resolved") return false;
    if (filter === "High" && w.priority !== "High") return false;
    if (filter === "Resolved" && w.status !== "resolved") return false;
    if (catFilter !== "All" && w.category !== catFilter) return false;
    return true;
  });

  return (
    <Shell title="Command Center" subtitle="Maintenance triage">
      {/* 1099-NEC Alert Banner */}
      {ytd?.flagged?.length > 0 && (
        <div data-testid="tax-1099-alert" className="mb-6 rounded-md border-2 border-[var(--pp-alert)] bg-red-50 p-4">
          {ytd.flagged.map(v => (
            <div key={v.vendor_id} className="text-sm font-semibold text-[var(--pp-alert)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>⚠️ 1099-NEC Alert: <strong>{v.vendor_name}</strong> has exceeded $600 (YTD ${v.ytd_total.toFixed(2)}) in payments this calendar year. Tax form required.</span>
            </div>
          ))}
        </div>
      )}
      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6 md:mb-8">
        <StatCard data-testid="stat-open" label="Open Tickets" value={stats?.open_wos ?? "—"} icon={<Clock className="w-5 h-5" />} accent="primary" />
        <StatCard data-testid="stat-high" label="High Priority" value={stats?.high_priority ?? "—"} icon={<AlertTriangle className="w-5 h-5" />} accent="alert" />
        <StatCard data-testid="stat-resolved" label="Resolved" value={stats?.resolved ?? "—"} icon={<CheckCircle2 className="w-5 h-5" />} accent="low" />
        <StatCard data-testid="stat-avg" label="Avg Resolution" value={stats?.avg_resolution_hours != null ? `${stats.avg_resolution_hours}h` : "—"} icon={<TrendingUp className="w-5 h-5" />} accent="primary" />
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <Filter className="w-4 h-4 text-[var(--pp-text-secondary)]" />
        {["All", "Open", "High", "Resolved"].map(f => (
          <button key={f} data-testid={`filter-status-${f.toLowerCase()}`} onClick={() => setFilter(f)} className={`pp-chip ${filter === f ? "pp-chip-active" : ""}`}>{f}</button>
        ))}
        <div className="w-px h-5 bg-[var(--pp-border)] mx-1" />
        {["All", ...CATEGORIES].map(c => (
          <button key={c} data-testid={`filter-cat-${c.replace(/\s+/g,'-').toLowerCase()}`} onClick={() => setCatFilter(c)} className={`pp-chip ${catFilter === c ? "pp-chip-active" : ""}`}>{c}</button>
        ))}
      </div>

      {/* Work Orders */}
      <div className="grid gap-3" data-testid="work-orders-list">
        {filtered.length === 0 && (
          <div className="pp-card p-8 text-center text-sm text-[var(--pp-text-secondary)]">No work orders match these filters.</div>
        )}
        {filtered.map(w => (
          <Link key={w.id} to={`/work-orders/${w.id}`} data-testid={`wo-${w.id}`} className="pp-card pp-card-hover p-5 grid md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-1 flex md:block items-center gap-3">
              <div className={`text-3xl font-extrabold pp-heading ${w.priority === "High" ? "text-[var(--pp-alert)]" : w.priority === "Medium" ? "text-yellow-600" : "text-green-600"}`}>{w.severity_score}</div>
              <div className="text-[10px] pp-label">Severity</div>
            </div>
            <div className="md:col-span-5">
              <div className="font-bold text-base">{w.title}</div>
              <div className="text-xs text-[var(--pp-text-secondary)] mt-0.5">{w.unit_name} · {w.tenant_name}</div>
            </div>
            <div className="md:col-span-2">
              <span className="pp-badge pp-badge-blue">{w.category}</span>
            </div>
            <div className="md:col-span-2">
              <span className={priorityClass(w.priority)}>{w.priority}</span>
              {(() => { const s = slaInfo(w); return s ? <span className={`${s.cls} ml-2`} data-testid={`sla-${w.id}`}>{s.label}</span> : null; })()}
            </div>
            <div className="md:col-span-2 text-right">
              <div className="pp-label">{statusLabel(w.status)}</div>
              <div className="text-xs text-[var(--pp-text-secondary)] mt-1">{fmtTime(w.created_at)}</div>
            </div>
          </Link>
        ))}
      </div>
    </Shell>
  );
}

function StatCard({ label, value, icon, accent, ...rest }) {
  const color = accent === "alert" ? "text-[var(--pp-alert)]" : accent === "low" ? "text-green-600" : "text-[var(--pp-primary)]";
  return (
    <div className="pp-card p-5" {...rest}>
      <div className="flex items-center justify-between">
        <span className="pp-label">{label}</span>
        <span className={color}>{icon}</span>
      </div>
      <div className="text-3xl font-extrabold pp-heading mt-3">{value}</div>
    </div>
  );
}
