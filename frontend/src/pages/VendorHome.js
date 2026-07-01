import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Wrench, LogOut, Activity, CheckCircle2, Play } from "lucide-react";
import { api, formatErr, statusLabel, priorityClass, fmtTime, slaInfo } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

export default function VendorHome() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [jobs, setJobs] = useState([]);

  const load = async () => { const { data } = await api.get("/vendor/work-orders"); setJobs(data); };
  useEffect(() => { load(); }, []);

  const setStatus = async (id, status) => {
    try {
      await api.post(`/vendor/work-orders/${id}/status`, { status });
      toast.success(`Marked ${statusLabel(status)}`);
      load();
    } catch (err) { toast.error(formatErr(err)); }
  };

  const doLogout = async () => { await logout(); nav("/vendor/login"); };

  return (
    <div className="min-h-screen bg-[var(--pp-bg)]">
      <header className="bg-white border-b border-[var(--pp-border)]">
        <div className="px-5 py-4 max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center"><Activity className="w-5 h-5 text-white" /></div>
            <div>
              <div className="text-base font-extrabold pp-heading">PropPulse</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--pp-text-secondary)]">Vendor · {user?.name}</div>
            </div>
          </div>
          <button onClick={doLogout} data-testid="vendor-logout-btn" className="pp-btn-ghost text-xs inline-flex items-center gap-1"><LogOut className="w-4 h-4" /> Sign out</button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-6">
        <div className="pp-fade-up mb-6">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tighter">Your Jobs</h1>
          <p className="text-sm text-[var(--pp-text-secondary)] mt-2">Update status as you work. Landlord and tenant are notified automatically.</p>
        </div>
        <div className="space-y-3" data-testid="vendor-jobs-list">
          {jobs.length === 0 && <div className="pp-card p-6 text-sm text-[var(--pp-text-secondary)] text-center">No jobs assigned yet.</div>}
          {jobs.map(w => {
            const s = slaInfo(w);
            return (
              <div key={w.id} className="pp-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-base">{w.title}</div>
                    <div className="text-xs text-[var(--pp-text-secondary)] mt-1">{w.unit_name} · {w.tenant_name} · {fmtTime(w.created_at)}</div>
                    <div className="text-sm text-[var(--pp-text-secondary)] mt-2 leading-relaxed">{w.description}</div>
                  </div>
                  <div className="text-right flex flex-col items-end gap-1">
                    <span className={priorityClass(w.priority)}>{w.priority}</span>
                    {s && <span className={s.cls}>{s.label}</span>}
                    <span className="pp-badge pp-badge-gray">{statusLabel(w.status)}</span>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[var(--pp-border)] flex gap-2 flex-wrap">
                  {w.status !== "in_progress" && w.status !== "resolved" && (
                    <button data-testid={`vendor-inprogress-${w.id}`} onClick={() => setStatus(w.id, "in_progress")} className="pp-btn-ghost text-xs inline-flex items-center gap-1"><Play className="w-3 h-3" /> Start work</button>
                  )}
                  {w.status !== "resolved" && (
                    <button data-testid={`vendor-resolve-${w.id}`} onClick={() => setStatus(w.id, "resolved")} className="pp-btn-primary text-xs inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Mark resolved</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
