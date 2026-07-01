import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Activity } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const { register, formatErr } = useAuth();
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register(form);
      toast.success("Welcome to PropPulse");
      nav("/dashboard");
    } catch (err) {
      toast.error(formatErr(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 mb-8">
          <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-extrabold tracking-tight pp-heading">PropPulse</span>
        </Link>
        <div className="pp-card p-7 md:p-8 pp-fade-up">
          <span className="pp-label">New landlord</span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 mb-6">Create your account</h1>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="pp-label">Full name</label>
              <input data-testid="register-name-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="pp-input mt-2" />
            </div>
            <div>
              <label className="pp-label">Email</label>
              <input data-testid="register-email-input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="pp-input mt-2" />
            </div>
            <div>
              <label className="pp-label">Password</label>
              <input data-testid="register-password-input" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="pp-input mt-2" />
            </div>
            <button data-testid="register-submit-btn" type="submit" disabled={busy} className="pp-btn-primary w-full">
              {busy ? "Creating…" : "Create account"}
            </button>
          </form>
          <div className="text-sm text-[var(--pp-text-secondary)] mt-5 text-center">
            Have an account? <Link to="/login" className="text-[var(--pp-primary)] font-semibold">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
