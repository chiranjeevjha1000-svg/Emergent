import React from "react";
import { Link } from "react-router-dom";
import { Building2, Activity, Zap, ShieldCheck, ArrowRight, Wrench } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-[var(--pp-bg)]">
      {/* Nav */}
      <nav className="border-b border-[var(--pp-border)] bg-white sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-extrabold tracking-tight pp-heading">PropPulse</span>
          </div>
          <div className="flex items-center gap-2 md:gap-3">
            <Link to="/vendor/login" data-testid="nav-vendor-login" className="text-sm font-semibold text-[var(--pp-text-secondary)] hover:text-[var(--pp-primary)] hidden md:inline">Vendor</Link>
            <Link to="/tenant/login" data-testid="nav-tenant-login" className="text-sm font-semibold text-[var(--pp-text-secondary)] hover:text-[var(--pp-primary)]">Tenant</Link>
            <Link to="/login" data-testid="nav-login-link" className="pp-btn-ghost text-sm">Landlord</Link>
            <Link to="/register" data-testid="nav-register-link" className="pp-btn-primary text-sm">Start Free</Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-5 md:px-8 pt-14 md:pt-24 pb-16 grid md:grid-cols-2 gap-10 items-center">
        <div className="pp-fade-up">
          <span className="pp-label">For landlords with 1–50 units</span>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tighter mt-4 leading-[1.05]">
            Cut repair time<br />
            from <span className="text-[var(--pp-alert)]">13 days</span> to <span className="text-[var(--pp-primary)]">13 hours</span>.
          </h1>
          <p className="text-base md:text-lg text-[var(--pp-text-secondary)] mt-5 max-w-lg leading-relaxed">
            PropPulse triages maintenance tickets the moment a tenant snaps a photo. Auto-priority, vendor dispatch, unified chat, and a clean audit trail — no shared phone numbers, no missed messages.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <Link to="/register" data-testid="hero-cta-register" className="pp-btn-primary inline-flex items-center gap-2">
              Start your free account <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/login" data-testid="hero-cta-demo" className="pp-btn-ghost inline-flex items-center gap-2">
              Try demo (admin@proppulse.com)
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-4 max-w-md">
            {[
              { k: "13.1d", l: "Industry median" },
              { k: "<24h", l: "PropPulse target" },
              { k: "4", l: "Auto-triage cats" },
            ].map((s, i) => (
              <div key={i} className="pp-card p-4">
                <div className="text-2xl font-extrabold pp-heading">{s.k}</div>
                <div className="text-xs text-[var(--pp-text-secondary)] mt-1">{s.l}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative pp-fade-up" style={{ animationDelay: "120ms" }}>
          <div className="absolute -inset-4 bg-[var(--pp-primary)] opacity-[0.04] rounded-2xl" />
          <img
            src="https://images.pexels.com/photos/35339499/pexels-photo-35339499.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"
            alt="Apartment building"
            className="relative rounded-xl border border-[var(--pp-border)] w-full object-cover h-[440px]"
          />
          <div className="relative -mt-16 ml-6 mr-6 pp-card p-4 bg-white shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="pp-label">Live Ticket</div>
                <div className="font-semibold mt-1">Kitchen sink leak — Oakwood 3B</div>
              </div>
              <span className="pp-badge pp-badge-high">High</span>
            </div>
            <div className="text-xs text-[var(--pp-text-secondary)] mt-2">Auto-dispatched to RapidFix Plumbing · ETA 2h</div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-7xl mx-auto px-5 md:px-8 py-16 md:py-20">
        <div className="mb-10 md:mb-14">
          <span className="pp-label">How it works</span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-3 max-w-xl">Built to remove every minute of friction.</h2>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { i: <Zap className="w-6 h-6" />, t: "Tenant Portal", d: "No-login token link. Tenants snap a photo, pick a category, submit in under 60 seconds." },
            { i: <Activity className="w-6 h-6" />, t: "Auto Triage", d: "Plumbing & HVAC tickets flag High Priority automatically. Severity scored 1–10." },
            { i: <Wrench className="w-6 h-6" />, t: "Smart Dispatch", d: "Top-rated vendors per category surface instantly. One tap to dispatch." },
            { i: <ShieldCheck className="w-6 h-6" />, t: "Audit Trail", d: "Every timestamp recorded from report to resolution. Compliance-ready ledger." },
          ].map((f, i) => (
            <div key={i} className="pp-card pp-card-hover p-6">
              <div className="w-10 h-10 rounded-md bg-[var(--pp-primary)] text-white flex items-center justify-center">{f.i}</div>
              <h3 className="text-lg font-bold mt-4">{f.t}</h3>
              <p className="text-sm text-[var(--pp-text-secondary)] mt-2 leading-relaxed">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-[var(--pp-border)] py-8 mt-10">
        <div className="max-w-7xl mx-auto px-5 md:px-8 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4" />
            <span className="text-sm">PropPulse · Lean maintenance OS for small landlords</span>
          </div>
          <div className="text-xs text-[var(--pp-text-secondary)]">© 2026 PropPulse</div>
        </div>
      </footer>
    </div>
  );
}
