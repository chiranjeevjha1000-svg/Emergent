import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Activity } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const [email, setEmail] = useState("admin@proppulse.com");
  const [password, setPassword] = useState("admin123");
  const [busy, setBusy] = useState(false);
  const { login, formatErr } = useAuth();
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      toast.success("Signed in");
      nav("/dashboard");
    } catch (err) {
      toast.error(formatErr(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 mb-8" data-testid="login-logo-link">
          <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-extrabold tracking-tight pp-heading">PropPulse</span>
        </Link>
        <div className="pp-card p-7 md:p-8 pp-fade-up">
          <span className="pp-label">Landlord access</span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 mb-1">Sign in</h1>
          <p className="text-sm text-[var(--pp-text-secondary)] mb-6">Demo: admin@proppulse.com · admin123</p>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="pp-label">Email</label>
              <input data-testid="login-email-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="pp-input mt-2" />
            </div>
            <div>
              <label className="pp-label">Password</label>
              <input data-testid="login-password-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pp-input mt-2" />
            </div>
            <button data-testid="login-submit-btn" type="submit" disabled={busy} className="pp-btn-primary w-full">
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <div className="text-sm text-[var(--pp-text-secondary)] mt-5 text-center">
            New here? <Link to="/register" data-testid="login-register-link" className="text-[var(--pp-primary)] font-semibold">Create account</Link>
          </div>
          <div className="pp-divider my-4" />
          <div className="text-sm text-[var(--pp-text-secondary)] text-center">
            Are you a tenant? <Link to="/tenant/login" data-testid="login-to-tenant-link" className="text-[var(--pp-primary)] font-semibold">Tenant sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
