import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Send, Paperclip, Image as ImageIcon, ChevronRight, Receipt, Plus, Sparkles, Loader2 } from "lucide-react";
import { api, fmtTime, priorityClass, statusLabel, fileUrl, formatErr } from "../lib/api";
import Shell from "./Shell";
import { useAuth } from "../context/AuthContext";

export default function WorkOrderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [wo, setWo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [chatBody, setChatBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("audit");
  const [newCost, setNewCost] = useState({ amount: "", description: "" });

  const load = async () => {
    const [w, m, l] = await Promise.all([
      api.get(`/work-orders/${id}`),
      api.get(`/work-orders/${id}/messages`),
      api.get(`/work-orders/${id}/ledger`),
    ]);
    setWo(w.data); setMessages(m.data); setLedger(l.data);
  };
  useEffect(() => { load(); }, [id]);

  const send = async (e) => {
    e?.preventDefault();
    if (!chatBody.trim()) return;
    try {
      await api.post(`/work-orders/${id}/messages`, {
        body: chatBody, sender: "landlord", sender_name: user?.name || "Landlord",
      });
      setChatBody("");
      const m = await api.get(`/work-orders/${id}/messages`);
      setMessages(m.data);
    } catch (err) { toast.error(formatErr(err)); }
  };

  const assign = async (vendor_id) => {
    setBusy(true);
    try {
      await api.post(`/work-orders/${id}/assign`, { vendor_id });
      toast.success("Vendor dispatched");
      await load();
    } catch (err) { toast.error(formatErr(err)); }
    finally { setBusy(false); }
  };

  const updateStatus = async (status) => {
    setBusy(true);
    try {
      await api.post(`/work-orders/${id}/status`, { status });
      toast.success(`Status: ${statusLabel(status)}`);
      await load();
    } catch (err) { toast.error(formatErr(err)); }
    finally { setBusy(false); }
  };

  const addLedger = async (e) => {
    e.preventDefault();
    if (!newCost.amount || !newCost.description) return;
    try {
      await api.post(`/work-orders/${id}/ledger`, {
        amount: parseFloat(newCost.amount),
        description: newCost.description,
        vendor_id: wo.vendor_id,
      });
      setNewCost({ amount: "", description: "" });
      const l = await api.get(`/work-orders/${id}/ledger`);
      setLedger(l.data);
      toast.success("Ledger entry added");
    } catch (err) { toast.error(formatErr(err)); }
  };

  if (!wo) return <Shell title="Loading…" />;

  const ledgerTotal = ledger.reduce((s, e) => s + (e.amount || 0), 0);

  return (
    <Shell
      title={wo.title}
      subtitle={`${wo.unit_name} · ${wo.tenant_name}`}
      right={
        <Link to="/dashboard" className="pp-btn-ghost text-sm inline-flex items-center gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      }
    >
      {/* Top status panel */}
      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <div className="pp-card p-5">
          <span className="pp-label">Severity</span>
          <div className="flex items-baseline gap-3 mt-2">
            <span className={`text-5xl font-extrabold pp-heading ${wo.priority === "High" ? "text-[var(--pp-alert)]" : wo.priority === "Medium" ? "text-yellow-600" : "text-green-600"}`}>{wo.severity_score}</span>
            <span className={priorityClass(wo.priority)}>{wo.priority}</span>
          </div>
          <p className="text-sm text-[var(--pp-text-secondary)] mt-3 leading-relaxed">{wo.description}</p>
        </div>
        <div className="pp-card p-5">
          <span className="pp-label">Category & Status</span>
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between"><span className="text-sm">Category</span><span className="pp-badge pp-badge-blue">{wo.category}</span></div>
            <div className="flex items-center justify-between"><span className="text-sm">Status</span><span className="pp-badge pp-badge-gray">{statusLabel(wo.status)}</span></div>
            <div className="flex items-center justify-between"><span className="text-sm">Vendor</span><span className="text-sm font-semibold">{wo.vendor_name || "Unassigned"}</span></div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {!wo.vendor_id && (
              <button data-testid="ai-dispatch-btn" disabled={busy} onClick={async () => {
                setBusy(true);
                try { const { data } = await api.post(`/work-orders/${id}/ai-dispatch`); toast.success(`AI dispatched ${data.vendor}`); await load(); }
                catch (err) { toast.error(formatErr(err)); } finally { setBusy(false); }
              }} className="pp-btn-primary text-xs inline-flex items-center gap-1">✨ AI Auto-Dispatch</button>
            )}
            {wo.status !== "in_progress" && wo.vendor_id && (
              <button data-testid="status-in-progress-btn" disabled={busy} onClick={() => updateStatus("in_progress")} className="pp-btn-ghost text-xs">Mark In Progress</button>
            )}
            {wo.status !== "resolved" && (
              <button data-testid="status-resolved-btn" disabled={busy} onClick={() => updateStatus("resolved")} className="pp-btn-primary text-xs">Mark Resolved</button>
            )}
          </div>
          {wo.ai_reason && (
            <div className="mt-3 text-xs bg-blue-50 border border-blue-200 rounded p-2 text-[var(--pp-primary)]">
              <span className="font-bold">🤖 AI reason:</span> {wo.ai_reason}
            </div>
          )}
        </div>
        <div className="pp-card p-5">
          <span className="pp-label">Suggested Vendors</span>
          <div className="mt-3 space-y-2" data-testid="suggested-vendors">
            {(wo.suggested_vendors || []).length === 0 && <div className="text-sm text-[var(--pp-text-secondary)]">No vendors. Add some in Vendors.</div>}
            {(wo.suggested_vendors || []).map(v => (
              <div key={v.id} className="flex items-center justify-between border border-[var(--pp-border)] rounded-md p-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{v.name}</div>
                  <div className="text-xs text-[var(--pp-text-secondary)]">★ {v.rating} · ${v.rate_per_hour}/h</div>
                </div>
                <button data-testid={`dispatch-${v.id}`} disabled={busy || wo.vendor_id === v.id} onClick={() => assign(v.id)} className="pp-btn-primary text-xs px-3 py-1.5">
                  {wo.vendor_id === v.id ? "Assigned" : "Dispatch"}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[var(--pp-border)] mb-5">
        {[["audit","Audit Trail"],["chat","Chat"],["ledger","Ledger & GST"]].map(([k,l]) => (
          <button key={k} data-testid={`tab-${k}`} onClick={() => setTab(k)} className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${tab === k ? "border-[var(--pp-primary)] text-[var(--pp-primary)]" : "border-transparent text-[var(--pp-text-secondary)]"}`}>{l}</button>
        ))}
      </div>

      {tab === "audit" && (
        <div className="pp-card p-6">
          <ol className="relative border-l border-[var(--pp-border)] ml-3">
            {(wo.audit_trail || []).map((a, i) => (
              <li key={i} className="ml-5 mb-5">
                <div className="absolute -left-2 mt-1.5 w-3.5 h-3.5 rounded-full bg-[var(--pp-primary)] ring-4 ring-white" />
                <div className="text-sm font-semibold">{a.event}</div>
                <div className="text-xs text-[var(--pp-text-secondary)] mt-0.5">{a.actor} · {fmtTime(a.at)}</div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {tab === "chat" && (
        <div className="pp-card flex flex-col h-[60vh]">
          <div className="flex-1 overflow-y-auto p-5 space-y-3" data-testid="chat-messages">
            {messages.length === 0 && <div className="text-center text-sm text-[var(--pp-text-secondary)] py-6">No messages yet</div>}
            {messages.map(m => {
              const mine = m.sender === "landlord";
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[78%] rounded-md px-3.5 py-2 ${mine ? "bg-[var(--pp-primary)] text-white" : "bg-neutral-100 text-[var(--pp-text)]"}`}>
                    <div className={`text-[10px] uppercase tracking-wider mb-0.5 ${mine ? "text-white/70" : "text-[var(--pp-text-secondary)]"}`}>{m.sender_name} · {m.sender}</div>
                    <div className="text-sm leading-relaxed">{m.body}</div>
                    {m.attachment_path && (
                      <img src={fileUrl(m.attachment_path)} alt="" className="mt-2 rounded max-h-48" />
                    )}
                    <div className={`text-[10px] mt-1 ${mine ? "text-white/60" : "text-[var(--pp-text-secondary)]"}`}>{fmtTime(m.at)}</div>
                  </div>
                </div>
              );
            })}
          </div>
          <form onSubmit={send} className="border-t border-[var(--pp-border)] p-3 flex gap-2">
            <input data-testid="chat-input" value={chatBody} onChange={(e) => setChatBody(e.target.value)} placeholder="Message landlord, tenant, or vendor…" className="pp-input flex-1" />
            <button data-testid="chat-send-btn" type="submit" className="pp-btn-primary inline-flex items-center gap-1.5"><Send className="w-4 h-4" /> Send</button>
          </form>
        </div>
      )}

      {tab === "ledger" && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2 pp-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Repair Cost Ledger</h3>
              <div className="text-right">
                <div className="pp-label">Total</div>
                <div className="text-2xl font-extrabold pp-heading">${ledgerTotal.toFixed(2)}</div>
              </div>
            </div>
            {ledger.length === 0 && <div className="text-sm text-[var(--pp-text-secondary)] py-4">No costs recorded yet.</div>}
            {ledger.map(e => (
              <div key={e.id} className="flex items-center justify-between py-2.5 border-b border-[var(--pp-border)] last:border-0">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{e.description}</div>
                  <div className="text-xs text-[var(--pp-text-secondary)]">{fmtTime(e.at)}</div>
                </div>
                <div className="text-sm font-bold">${e.amount.toFixed(2)}</div>
              </div>
            ))}
            <form onSubmit={addLedger} className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input data-testid="ledger-amount-input" type="number" step="0.01" placeholder="Amount" required value={newCost.amount} onChange={(e) => setNewCost({ ...newCost, amount: e.target.value })} className="pp-input" />
              <input data-testid="ledger-desc-input" placeholder="Description (e.g. parts + labor)" required value={newCost.description} onChange={(e) => setNewCost({ ...newCost, description: e.target.value })} className="pp-input sm:col-span-1" />
              <button data-testid="ledger-add-btn" type="submit" className="pp-btn-primary inline-flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" /> Add Entry</button>
            </form>
          </div>
          <div className="pp-card p-5">
            <span className="pp-label flex items-center gap-1.5"><Receipt className="w-3.5 h-3.5" /> GST Compliance</span>
            <p className="text-sm text-[var(--pp-text-secondary)] mt-2 leading-relaxed">
              For Indian markets: when monthly repair charges exceed <span className="font-bold text-[var(--pp-text)]">₹7,500</span> on a single unit, GST workflows must be triggered.
            </p>
            <div className="mt-4">
              <div className="pp-label">This work order</div>
              <div className="text-2xl font-extrabold pp-heading mt-1">${ledgerTotal.toFixed(2)}</div>
              <div className="text-xs text-[var(--pp-text-secondary)] mt-1">≈ ₹{(ledgerTotal * 83).toFixed(0)}</div>
            </div>
            {ledgerTotal * 83 > 7500 ? (
              <div className="mt-4 p-3 rounded-md bg-red-50 border border-red-200">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--pp-alert)]">GST Threshold Exceeded</div>
                <p className="text-xs text-red-700 mt-1">Trigger GST workflow for this unit.</p>
              </div>
            ) : (
              <div className="mt-4 p-3 rounded-md bg-green-50 border border-green-200">
                <div className="text-xs font-bold uppercase tracking-wider text-green-700">Under GST Threshold</div>
              </div>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}
