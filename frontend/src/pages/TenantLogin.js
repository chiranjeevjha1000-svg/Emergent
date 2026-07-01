import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Activity, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function TenantLogin() {
  const [email, setEmail] = useState("james@example.com");
  const [password, setPassword] = useState("tenant123");
  const [busy, setBusy] = useState(false);
  const { tenantLogin, formatErr } = useAuth();
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const data = await tenantLogin(email, password);
      toast.success(`Welcome, ${data.name}`);
      nav("/tenant");
    } catch (err) {
      toast.error(formatErr(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 mb-8" data-testid="tenant-login-logo-link">
          <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-extrabold tracking-tight pp-heading">PropPulse</span>
        </Link>
        <div className="pp-card p-7 md:p-8 pp-fade-up">
          <div className="w-12 h-12 rounded-md bg-blue-50 flex items-center justify-center mb-4">
            <User className="w-6 h-6 text-[var(--pp-primary)]" />
          </div>
          <span className="pp-label">Tenant access</span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 mb-1">Tenant sign in</h1>
          <p className="text-sm text-[var(--pp-text-secondary)] mb-6">Demo: james@example.com · tenant123</p>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="pp-label">Email</label>
              <input data-testid="tenant-login-email-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="pp-input mt-2" />
            </div>
            <div>
              <label className="pp-label">Password</label>
              <input data-testid="tenant-login-password-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pp-input mt-2" />
            </div>
            <button data-testid="tenant-login-submit-btn" type="submit" disabled={busy} className="pp-btn-primary w-full">
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <div className="text-sm text-[var(--pp-text-secondary)] mt-5 text-center">
            Are you a landlord? <Link to="/login" data-testid="tenant-to-landlord-link" className="text-[var(--pp-primary)] font-semibold">Landlord sign in</Link>
          </div>
          <div className="pp-divider my-4" />
          <div className="text-sm text-[var(--pp-text-secondary)] text-center">
            Have an invite code? <Link to="/tenant/register" data-testid="tenant-to-register-link" className="text-[var(--pp-primary)] font-semibold">Claim your unit</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
