import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Wrench, Activity } from "lucide-react";
import { api, formatErr, setToken } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export default function VendorLogin() {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ email: "", password: "", invite_code: "" });
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const url = mode === "login" ? "/auth/vendor-login" : "/auth/vendor-register";
      const payload = mode === "login" ? { email: form.email, password: form.password } : form;
      const { data } = await api.post(url, payload);
      if (data.token) setToken(data.token);
      toast.success(`Welcome, ${data.name}`);
      window.location.href = "/vendor";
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
          <div className="w-12 h-12 rounded-md bg-blue-50 flex items-center justify-center mb-4">
            <Wrench className="w-6 h-6 text-[var(--pp-primary)]" />
          </div>
          <span className="pp-label">Vendor access</span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 mb-1">Vendor {mode === "login" ? "sign in" : "sign up"}</h1>
          <p className="text-sm text-[var(--pp-text-secondary)] mb-6">
            {mode === "login" ? "Demo: ops@rapidfix.com · vendor123" : "Use the invite code from your landlord"}
          </p>
          <form onSubmit={submit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label className="pp-label">Invite Code</label>
                <input data-testid="vendor-invite-input" required value={form.invite_code} onChange={(e) => setForm({ ...form, invite_code: e.target.value })} className="pp-input mt-2" />
              </div>
            )}
            <div>
              <label className="pp-label">Email</label>
              <input data-testid="vendor-login-email-input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="pp-input mt-2" placeholder={mode === "login" ? "ops@rapidfix.com" : "you@company.com"} />
            </div>
            <div>
              <label className="pp-label">Password</label>
              <input data-testid="vendor-login-password-input" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="pp-input mt-2" placeholder={mode === "login" ? "vendor123" : ""} />
            </div>
            <button data-testid="vendor-login-submit-btn" disabled={busy} className="pp-btn-primary w-full">{busy ? "…" : (mode === "login" ? "Sign in" : "Create account")}</button>
          </form>
          <div className="text-sm text-[var(--pp-text-secondary)] mt-5 text-center">
            {mode === "login" ? (
              <>Have an invite? <button onClick={() => setMode("register")} className="text-[var(--pp-primary)] font-semibold">Register</button></>
            ) : (
              <>Already registered? <button onClick={() => setMode("login")} className="text-[var(--pp-primary)] font-semibold">Sign in</button></>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
