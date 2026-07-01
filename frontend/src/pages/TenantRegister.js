import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { User, Activity } from "lucide-react";
import { api, formatErr, setToken } from "../lib/api";

export default function TenantRegister() {
  const [form, setForm] = useState({ email: "", password: "", invite_code: "" });
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post("/auth/tenant-register", form);
      if (data.token) setToken(data.token);
      toast.success(`Welcome, ${data.name}`);
      window.location.href = "/tenant";
    } catch (err) { toast.error(formatErr(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 mb-8">
          <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center"><Activity className="w-5 h-5 text-white" /></div>
          <span className="text-xl font-extrabold tracking-tight pp-heading">PropPulse</span>
        </Link>
        <div className="pp-card p-7 md:p-8 pp-fade-up">
          <div className="w-12 h-12 rounded-md bg-blue-50 flex items-center justify-center mb-4"><User className="w-6 h-6 text-[var(--pp-primary)]" /></div>
          <span className="pp-label">Tenant sign up</span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 mb-1">Claim your unit</h1>
          <p className="text-sm text-[var(--pp-text-secondary)] mb-6">Enter the invite code from your landlord to bind your account to your unit.</p>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="pp-label">Invite Code</label>
              <input data-testid="tenant-register-code-input" required value={form.invite_code} onChange={(e) => setForm({ ...form, invite_code: e.target.value })} className="pp-input mt-2" placeholder="e.g. Ab3xY-9" />
            </div>
            <div>
              <label className="pp-label">Email</label>
              <input data-testid="tenant-register-email-input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="pp-input mt-2" />
            </div>
            <div>
              <label className="pp-label">Password</label>
              <input data-testid="tenant-register-password-input" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="pp-input mt-2" />
            </div>
            <button data-testid="tenant-register-submit-btn" disabled={busy} className="pp-btn-primary w-full">{busy ? "…" : "Create account"}</button>
          </form>
          <div className="text-sm text-[var(--pp-text-secondary)] mt-5 text-center">
            Already have an account? <Link to="/tenant/login" className="text-[var(--pp-primary)] font-semibold">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
