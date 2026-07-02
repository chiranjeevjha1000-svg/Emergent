import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { api, formatErr } from "../lib/api";
import Shell from "./Shell";

export default function Units() {
  const [units, setUnits] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", address: "", tenant_name: "", tenant_phone: "", tenant_email: "" });

  const load = async () => {
    const { data } = await api.get("/units");
    setUnits(data);
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post("/units", form);
      if (data.temporary_password) {
        toast.success(`Unit added. Tenant PIN: ${data.temporary_password} (SMS sent to ${form.tenant_phone})`, { duration: 12000 });
      } else {
        toast.success("Unit added");
      }
      setShowForm(false);
      setForm({ name: "", address: "", tenant_name: "", tenant_phone: "", tenant_email: "" });
      load();
    } catch (err) { toast.error(formatErr(err)); }
  };

  const del = async (id) => {
    if (!window.confirm("Delete unit?")) return;
    await api.delete(`/units/${id}`);
    load();
  };

  const copyPortal = (token) => {
    const link = `${window.location.origin}/report/${token}`;
    navigator.clipboard.writeText(link);
    toast.success("Tenant portal link copied");
  };

  return (
    <Shell
      title="Units"
      subtitle="Properties & tenants"
      right={<button data-testid="add-unit-btn" onClick={() => setShowForm(!showForm)} className="pp-btn-primary inline-flex items-center gap-1.5 text-sm"><Plus className="w-4 h-4" /> Add Unit</button>}
    >
      {showForm && (
        <form onSubmit={create} className="pp-card p-5 mb-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          <input data-testid="unit-name-input" required placeholder="Unit name (e.g. Oakwood 3B)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="pp-input" />
          <input required placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="pp-input" />
          <input data-testid="unit-tenant-name-input" required placeholder="Tenant name" value={form.tenant_name} onChange={(e) => setForm({ ...form, tenant_name: e.target.value })} className="pp-input" />
          <input data-testid="unit-tenant-phone-input" required placeholder="Tenant phone (E.164)" value={form.tenant_phone} onChange={(e) => setForm({ ...form, tenant_phone: e.target.value })} className="pp-input" />
          <input placeholder="Tenant email (optional)" value={form.tenant_email} onChange={(e) => setForm({ ...form, tenant_email: e.target.value })} className="pp-input md:col-span-2" />
          <button data-testid="unit-save-btn" className="pp-btn-primary md:col-span-2">Save Unit</button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {units.length === 0 && <div className="pp-card p-6 text-sm text-[var(--pp-text-secondary)]">No units yet.</div>}
        {units.map(u => (
          <div key={u.id} className="pp-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-bold text-lg">{u.name}</div>
                <div className="text-xs text-[var(--pp-text-secondary)] mt-1">{u.address}</div>
                <div className="mt-3 pt-3 border-t border-[var(--pp-border)] grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="pp-label">Tenant</div>
                    <div className="font-medium mt-1">{u.tenant_name}</div>
                  </div>
                  <div>
                    <div className="pp-label">Phone</div>
                    <div className="font-medium mt-1">{u.tenant_phone}</div>
                  </div>
                </div>
              </div>
              <button data-testid={`del-unit-${u.id}`} onClick={() => del(u.id)} className="pp-btn-ghost p-2"><Trash2 className="w-4 h-4" /></button>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--pp-border)] flex items-center gap-2 flex-wrap">
              <span className="pp-label">Tenant Portal Link</span>
              <code className="text-xs bg-neutral-100 px-2 py-1 rounded truncate max-w-[180px]">/report/{u.portal_token}</code>
              <button data-testid={`copy-portal-${u.id}`} onClick={() => copyPortal(u.portal_token)} className="pp-btn-ghost text-xs inline-flex items-center gap-1"><Copy className="w-3 h-3" /> Copy</button>
              <a data-testid={`open-portal-${u.id}`} href={`/report/${u.portal_token}`} target="_blank" rel="noreferrer" className="pp-btn-ghost text-xs inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" /> Open</a>
            </div>
            {u.invite_code && !u.email_registered && (
              <div className="mt-3 pt-3 border-t border-[var(--pp-border)] flex items-center gap-2 flex-wrap">
                <span className="pp-label">Tenant PIN / Invite</span>
                <code className="text-xs bg-blue-50 text-[var(--pp-primary)] font-bold px-2 py-1 rounded">{u.invite_code}</code>
                <button onClick={() => { navigator.clipboard.writeText(u.invite_code); toast.success("Copied"); }} className="pp-btn-ghost text-xs inline-flex items-center gap-1"><Copy className="w-3 h-3" /> Copy</button>
                <button
                  data-testid={`regen-pin-${u.id}`}
                  onClick={async () => {
                    if (!window.confirm("Regenerate PIN? Old code will stop working immediately.")) return;
                    try {
                      const { data } = await api.post(`/units/${u.id}/regenerate-pin`);
                      toast.success(`New PIN: ${data.temporary_password} (SMS sent, valid 24h)`, { duration: 15000 });
                      load();
                    } catch (err) { toast.error(formatErr(err)); }
                  }}
                  className="pp-btn-primary text-xs inline-flex items-center gap-1"
                ><RefreshCw className="w-3 h-3" /> Regenerate PIN</button>
                {u.pin_expires_at && (
                  <span className="text-xs text-[var(--pp-text-secondary)]">
                    Expires {new Date(u.pin_expires_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>
            )}
            {u.email_registered && (
              <div className="mt-3 pt-3 border-t border-[var(--pp-border)] text-xs text-green-700">✓ Tenant claimed this unit ({u.tenant_email})</div>
            )}
          </div>
        ))}
      </div>
    </Shell>
  );
}
