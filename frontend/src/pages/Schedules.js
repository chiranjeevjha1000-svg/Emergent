import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, RotateCw, Calendar } from "lucide-react";
import { api, formatErr, CATEGORIES, fmtTime } from "../lib/api";
import Shell from "./Shell";

export default function Schedules() {
  const [schedules, setSchedules] = useState([]);
  const [units, setUnits] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ unit_id: "", title: "", description: "", category: "HVAC", interval_days: 90 });

  const load = async () => {
    const [s, u] = await Promise.all([api.get("/schedules"), api.get("/units")]);
    setSchedules(s.data); setUnits(u.data);
    if (u.data[0] && !form.unit_id) setForm(f => ({ ...f, unit_id: u.data[0].id }));
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/schedules", { ...form, interval_days: parseInt(form.interval_days) });
      toast.success("Schedule added");
      setShowForm(false);
      load();
    } catch (err) { toast.error(formatErr(err)); }
  };

  const runNow = async (id) => {
    try { await api.post(`/schedules/${id}/run`); toast.success("Work order created from schedule"); load(); }
    catch (err) { toast.error(formatErr(err)); }
  };

  const del = async (id) => { if (!window.confirm("Delete?")) return; await api.delete(`/schedules/${id}`); load(); };

  return (
    <Shell
      title="Recurring Maintenance"
      subtitle="Schedules"
      right={<button data-testid="add-schedule-btn" onClick={() => setShowForm(!showForm)} className="pp-btn-primary inline-flex items-center gap-1.5 text-sm"><Plus className="w-4 h-4" /> New Schedule</button>}
    >
      {showForm && (
        <form onSubmit={create} className="pp-card p-5 mb-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          <select data-testid="schedule-unit-input" required value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: e.target.value })} className="pp-input">
            <option value="">Select unit…</option>
            {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="pp-input">
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
          <input data-testid="schedule-title-input" required placeholder="Title (e.g. HVAC quarterly filter)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="pp-input md:col-span-2" />
          <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="pp-input md:col-span-2" />
          <input type="number" min="1" placeholder="Every X days" value={form.interval_days} onChange={(e) => setForm({ ...form, interval_days: e.target.value })} className="pp-input" />
          <button data-testid="schedule-save-btn" className="pp-btn-primary">Save</button>
        </form>
      )}
      <div className="grid gap-3">
        {schedules.length === 0 && <div className="pp-card p-6 text-sm text-[var(--pp-text-secondary)]">No recurring schedules yet. Great for HVAC filter changes, gutter cleaning, water heater flushes.</div>}
        {schedules.map(s => (
          <div key={s.id} className="pp-card p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-bold flex items-center gap-2">{s.title} <span className="pp-badge pp-badge-blue">{s.category}</span></div>
              <div className="text-xs text-[var(--pp-text-secondary)] mt-1 flex items-center gap-3">
                <span>{s.unit_name}</span>
                <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> Every {s.interval_days}d</span>
                <span>Next: {fmtTime(s.next_run)}</span>
                <span>Runs: {s.runs || 0}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <button data-testid={`run-schedule-${s.id}`} onClick={() => runNow(s.id)} className="pp-btn-ghost text-xs inline-flex items-center gap-1"><RotateCw className="w-3 h-3" /> Run now</button>
              <button data-testid={`del-schedule-${s.id}`} onClick={() => del(s.id)} className="pp-btn-ghost p-2"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}
