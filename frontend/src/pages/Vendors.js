import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Star } from "lucide-react";
import { api, formatErr, CATEGORIES } from "../lib/api";
import Shell from "./Shell";

export default function Vendors() {
  const [vendors, setVendors] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", category: "Plumbing", phone: "", email: "", rate_per_hour: 80, rating: 4.5 });

  const load = async () => {
    const { data } = await api.get("/vendors");
    setVendors(data);
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/vendors", { ...form, rate_per_hour: parseFloat(form.rate_per_hour), rating: parseFloat(form.rating) });
      toast.success("Vendor added");
      setShowForm(false);
      setForm({ name: "", category: "Plumbing", phone: "", email: "", rate_per_hour: 80, rating: 4.5 });
      load();
    } catch (err) { toast.error(formatErr(err)); }
  };

  const del = async (id) => {
    if (!window.confirm("Delete vendor?")) return;
    await api.delete(`/vendors/${id}`);
    load();
  };

  const grouped = CATEGORIES.map(c => ({ category: c, items: vendors.filter(v => v.category === c) }));

  return (
    <Shell
      title="Vendors"
      subtitle="Dispatch network"
      right={<button data-testid="add-vendor-btn" onClick={() => setShowForm(!showForm)} className="pp-btn-primary inline-flex items-center gap-1.5 text-sm"><Plus className="w-4 h-4" /> Add Vendor</button>}
    >
      {showForm && (
        <form onSubmit={create} className="pp-card p-5 mb-6 grid grid-cols-1 md:grid-cols-3 gap-3">
          <input data-testid="vendor-name-input" required placeholder="Vendor name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="pp-input md:col-span-2" />
          <select data-testid="vendor-category-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="pp-input">
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
          <input required placeholder="Phone (e.g. +15551234567)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="pp-input" />
          <input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="pp-input" />
          <input type="number" step="0.5" placeholder="Rate $/h" value={form.rate_per_hour} onChange={(e) => setForm({ ...form, rate_per_hour: e.target.value })} className="pp-input" />
          <input type="number" step="0.1" min="0" max="5" placeholder="Rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} className="pp-input" />
          <button data-testid="vendor-save-btn" className="pp-btn-primary md:col-span-3">Save Vendor</button>
        </form>
      )}

      <div className="space-y-6">
        {grouped.map(({ category, items }) => (
          <div key={category}>
            <h3 className="text-base font-bold mb-2.5 flex items-center gap-2">
              <span className="pp-badge pp-badge-blue">{category}</span>
              <span className="text-xs text-[var(--pp-text-secondary)]">{items.length} vendor{items.length !== 1 ? "s" : ""}</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {items.length === 0 && <div className="text-sm text-[var(--pp-text-secondary)] pp-card p-4">None yet.</div>}
              {items.map(v => (
                <div key={v.id} className="pp-card p-4">
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{v.name}</div>
                      <div className="text-xs text-[var(--pp-text-secondary)] flex items-center gap-2 mt-1">
                        <span className="inline-flex items-center gap-1"><Star className="w-3 h-3" /> {v.rating}</span>
                        <span>·</span>
                        <span>${v.rate_per_hour}/h</span>
                        <span>·</span>
                        <span className="truncate">{v.phone}</span>
                      </div>
                    </div>
                    <button data-testid={`del-vendor-${v.id}`} onClick={() => del(v.id)} className="pp-btn-ghost p-2"><Trash2 className="w-4 h-4" /></button>
                  </div>
                  {v.invite_code && !v.email_registered && (
                    <div className="mt-3 pt-2 border-t border-[var(--pp-border)] flex items-center gap-2 flex-wrap text-xs">
                      <span className="pp-label">Vendor Signup Code</span>
                      <code className="bg-blue-50 text-[var(--pp-primary)] font-bold px-2 py-1 rounded">{v.invite_code}</code>
                      <button onClick={() => { navigator.clipboard.writeText(v.invite_code); toast.success("Copied"); }} className="pp-btn-ghost text-xs">Copy</button>
                    </div>
                  )}
                  {v.email_registered && v.email && (
                    <div className="mt-3 pt-2 border-t border-[var(--pp-border)] text-xs text-green-700">✓ Registered ({v.email})</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}
