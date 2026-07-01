import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { Camera, Send, CheckCircle2, Activity, ChevronLeft, X } from "lucide-react";
import { api, formatErr, CATEGORIES, statusLabel, priorityClass, fmtTime, fileUrl } from "../lib/api";

export default function TenantPortal() {
  const { token } = useParams();
  const [unit, setUnit] = useState(null);
  const [wos, setWos] = useState([]);
  const [view, setView] = useState("list"); // list | new | detail
  const [activeWo, setActiveWo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [chatBody, setChatBody] = useState("");
  const fileRef = useRef(null);

  const [form, setForm] = useState({ title: "", description: "", category: "Plumbing" });
  const [uploads, setUploads] = useState([]); // [{path, filename}]
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const u = await api.get(`/portal/${token}`);
        setUnit(u.data);
        const w = await api.get(`/portal/${token}/work-orders`);
        setWos(w.data);
      } catch (err) {
        toast.error(formatErr(err));
      }
    })();
  }, [token]);

  const openDetail = async (wo) => {
    setActiveWo(wo);
    setView("detail");
    const m = await api.get(`/work-orders/${wo.id}/messages`);
    setMessages(m.data);
  };

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setBusy(true);
    try {
      for (const f of files) {
        const fd = new FormData();
        fd.append("file", f);
        fd.append("token", token);
        const { data } = await api.post("/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
        setUploads(u => [...u, { path: data.path, filename: data.filename }]);
      }
    } catch (err) { toast.error(formatErr(err)); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(`/portal/${token}/work-orders`, {
        ...form, photo_paths: uploads.map(u => u.path),
      });
      toast.success("Issue submitted");
      setWos(prev => [data, ...prev]);
      setForm({ title: "", description: "", category: "Plumbing" });
      setUploads([]);
      setView("list");
    } catch (err) { toast.error(formatErr(err)); }
    finally { setBusy(false); }
  };

  const sendMsg = async (e) => {
    e.preventDefault();
    if (!chatBody.trim() || !activeWo) return;
    try {
      await api.post(`/portal/${token}/work-orders/${activeWo.id}/messages`, {
        body: chatBody, sender: "tenant", sender_name: unit.tenant_name,
      });
      setChatBody("");
      const m = await api.get(`/work-orders/${activeWo.id}/messages`);
      setMessages(m.data);
    } catch (err) { toast.error(formatErr(err)); }
  };

  if (!unit) return <div className="min-h-screen flex items-center justify-center text-sm text-neutral-500">Loading…</div>;

  return (
    <div className="min-h-screen bg-[var(--pp-bg)] flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-[var(--pp-border)] sticky top-0 z-20">
        <div className="px-5 py-4 max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-base font-extrabold pp-heading">PropPulse</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--pp-text-secondary)]">Tenant portal</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold">{unit.tenant_name}</div>
            <div className="text-[10px] text-[var(--pp-text-secondary)]">{unit.name}</div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl mx-auto w-full px-5 py-6 pb-32">
        {view === "list" && (
          <>
            <div className="pp-fade-up mb-6">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tighter">Hi {unit.tenant_name.split(" ")[0]} 👋</h1>
              <p className="text-sm text-[var(--pp-text-secondary)] mt-2 leading-relaxed">Report any issue with your unit. We'll dispatch the right vendor within hours.</p>
            </div>
            <h2 className="pp-label mb-3">Your Tickets</h2>
            <div className="space-y-3">
              {wos.length === 0 && <div className="pp-card p-6 text-sm text-[var(--pp-text-secondary)] text-center">No tickets yet. Tap below to report your first issue.</div>}
              {wos.map(w => (
                <button key={w.id} data-testid={`tenant-wo-${w.id}`} onClick={() => openDetail(w)} className="w-full text-left pp-card pp-card-hover p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold">{w.title}</div>
                      <div className="text-xs text-[var(--pp-text-secondary)] mt-1">{fmtTime(w.created_at)}</div>
                    </div>
                    <span className={priorityClass(w.priority)}>{w.priority}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="pp-badge pp-badge-blue">{w.category}</span>
                    <span className="font-semibold">{statusLabel(w.status)}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {view === "new" && (
          <form onSubmit={submit} className="pp-fade-up">
            <button type="button" onClick={() => setView("list")} className="pp-btn-ghost text-xs inline-flex items-center gap-1 mb-4"><ChevronLeft className="w-4 h-4" /> Back</button>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-1">Report an issue</h1>
            <p className="text-sm text-[var(--pp-text-secondary)] mb-6">Pick a category, snap photos, and submit. We handle the rest.</p>

            <div className="space-y-5">
              <div>
                <label className="pp-label">Category</label>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {CATEGORIES.map(c => (
                    <button type="button" key={c} data-testid={`cat-${c.replace(/\s+/g, '-')}`} onClick={() => setForm({ ...form, category: c })} className={`p-4 text-left border rounded-md transition-all ${form.category === c ? "border-[var(--pp-primary)] bg-blue-50" : "border-[var(--pp-border)] hover:border-neutral-300"}`}>
                      <div className="font-bold">{c}</div>
                      {(c === "Plumbing" || c === "HVAC") && <div className="text-[10px] uppercase tracking-wider text-[var(--pp-alert)] mt-1">Auto High Priority</div>}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="pp-label">Title</label>
                <input data-testid="tenant-title-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Kitchen sink leaking" className="pp-input mt-2" />
              </div>
              <div>
                <label className="pp-label">Describe the issue</label>
                <textarea data-testid="tenant-desc-input" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} className="pp-input mt-2 resize-none" placeholder="When did it start? How bad is it?"></textarea>
              </div>
              <div>
                <label className="pp-label">Photos / Videos</label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {uploads.map((u, i) => (
                    <div key={i} className="relative w-20 h-20 rounded-md overflow-hidden border border-[var(--pp-border)]">
                      <img src={fileUrl(u.path)} alt="" className="w-full h-full object-cover" />
                      <button type="button" onClick={() => setUploads(uploads.filter((_, idx) => idx !== i))} className="absolute top-0.5 right-0.5 bg-white/95 rounded-full p-0.5"><X className="w-3 h-3" /></button>
                    </div>
                  ))}
                  <button type="button" data-testid="tenant-photo-upload-btn" disabled={busy} onClick={() => fileRef.current?.click()} className="w-20 h-20 border-2 border-dashed border-[var(--pp-border)] rounded-md flex flex-col items-center justify-center text-[var(--pp-text-secondary)] hover:border-[var(--pp-primary)] hover:text-[var(--pp-primary)] transition-colors">
                    <Camera className="w-5 h-5" />
                    <span className="text-[10px] mt-1">Add</span>
                  </button>
                  <input ref={fileRef} type="file" accept="image/*,video/*" multiple onChange={handleFiles} className="hidden" />
                </div>
              </div>
            </div>
          </form>
        )}

        {view === "detail" && activeWo && (
          <div className="pp-fade-up">
            <button type="button" onClick={() => setView("list")} className="pp-btn-ghost text-xs inline-flex items-center gap-1 mb-4"><ChevronLeft className="w-4 h-4" /> Back</button>
            <div className="pp-card p-5 mb-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-lg">{activeWo.title}</div>
                  <div className="text-xs text-[var(--pp-text-secondary)] mt-1">{fmtTime(activeWo.created_at)}</div>
                </div>
                <span className={priorityClass(activeWo.priority)}>{activeWo.priority}</span>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="pp-badge pp-badge-blue">{activeWo.category}</span>
                <span className="text-sm font-semibold">{statusLabel(activeWo.status)}</span>
              </div>
              {activeWo.vendor_name && (
                <div className="mt-3 pt-3 border-t border-[var(--pp-border)] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                  <span className="text-sm">Vendor: <span className="font-semibold">{activeWo.vendor_name}</span></span>
                </div>
              )}
            </div>

            <h3 className="pp-label mb-2">Conversation</h3>
            <div className="pp-card flex flex-col h-[55vh]">
              <div className="flex-1 overflow-y-auto p-4 space-y-3" data-testid="tenant-chat-messages">
                {messages.map(m => {
                  const mine = m.sender === "tenant";
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[80%] rounded-md px-3.5 py-2 ${mine ? "bg-[var(--pp-primary)] text-white" : "bg-neutral-100"}`}>
                        <div className={`text-[10px] uppercase tracking-wider mb-0.5 ${mine ? "text-white/70" : "text-[var(--pp-text-secondary)]"}`}>{m.sender_name}</div>
                        <div className="text-sm leading-relaxed">{m.body}</div>
                        <div className={`text-[10px] mt-1 ${mine ? "text-white/60" : "text-[var(--pp-text-secondary)]"}`}>{fmtTime(m.at)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={sendMsg} className="border-t border-[var(--pp-border)] p-2.5 flex gap-2">
                <input data-testid="tenant-chat-input" value={chatBody} onChange={(e) => setChatBody(e.target.value)} placeholder="Message your landlord…" className="pp-input flex-1" />
                <button data-testid="tenant-chat-send-btn" type="submit" className="pp-btn-primary"><Send className="w-4 h-4" /></button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Fixed bottom action for one-handed operation */}
      {view === "list" && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-[var(--pp-border)] p-4 z-10">
          <div className="max-w-2xl mx-auto">
            <button data-testid="tenant-new-issue-btn" onClick={() => setView("new")} className="pp-btn-primary w-full text-base py-3.5 inline-flex items-center justify-center gap-2">
              <Camera className="w-5 h-5" /> Report a new issue
            </button>
          </div>
        </div>
      )}

      {view === "new" && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-[var(--pp-border)] p-4 z-10">
          <div className="max-w-2xl mx-auto flex gap-2">
            <button onClick={() => setView("list")} className="pp-btn-ghost flex-1">Cancel</button>
            <button data-testid="tenant-submit-issue-btn" disabled={busy || !form.title || !form.description} onClick={submit} className="pp-btn-primary flex-[2] inline-flex items-center justify-center gap-2">
              {busy ? "Submitting…" : <><Send className="w-4 h-4" /> Submit Issue</>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
