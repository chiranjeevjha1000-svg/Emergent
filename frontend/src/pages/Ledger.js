import React, { useEffect, useState } from "react";
import { Receipt, AlertTriangle } from "lucide-react";
import { api } from "../lib/api";
import Shell from "./Shell";

export default function Ledger() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    api.get("/ledger/summary").then(r => setSummary(r.data));
  }, []);

  return (
    <Shell title="Ledger & GST Compliance" subtitle="Financial">
      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <div className="pp-card p-5">
          <span className="pp-label">Total this month</span>
          <div className="text-3xl font-extrabold pp-heading mt-2">${summary?.total?.toFixed(2) || "0.00"}</div>
          <div className="text-xs text-[var(--pp-text-secondary)] mt-1">≈ ₹{((summary?.total || 0) * 83).toFixed(0)}</div>
        </div>
        <div className="pp-card p-5">
          <span className="pp-label">Active Units</span>
          <div className="text-3xl font-extrabold pp-heading mt-2">{summary?.by_unit?.length || 0}</div>
        </div>
        <div className="pp-card p-5">
          <span className="pp-label">GST flagged</span>
          <div className="text-3xl font-extrabold pp-heading mt-2 text-[var(--pp-alert)]">{(summary?.by_unit || []).filter(u => u.gst_flag).length}</div>
          <div className="text-xs text-[var(--pp-text-secondary)] mt-1">Units exceeding ₹7,500/mo</div>
        </div>
      </div>

      <div className="pp-card p-5">
        <h3 className="text-lg font-bold mb-3 flex items-center gap-2"><Receipt className="w-5 h-5" /> By Unit (current month)</h3>
        {(summary?.by_unit || []).length === 0 && <div className="text-sm text-[var(--pp-text-secondary)] py-3">No spend recorded this month.</div>}
        <div className="divide-y divide-[var(--pp-border)]">
          {(summary?.by_unit || []).map(u => (
            <div key={u.unit_id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">{u.unit_name}</div>
                <div className="text-xs text-[var(--pp-text-secondary)]">{u.entries} entr{u.entries !== 1 ? "ies" : "y"}</div>
              </div>
              <div className="text-right">
                <div className="font-bold">${u.total.toFixed(2)}</div>
                {u.gst_flag ? (
                  <span className="pp-badge pp-badge-high inline-flex items-center gap-1 mt-1"><AlertTriangle className="w-3 h-3" /> GST Trigger</span>
                ) : (
                  <span className="pp-badge pp-badge-low mt-1">Under threshold</span>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-[var(--pp-text-secondary)] mt-4 leading-relaxed">
          <strong>India GST rule:</strong> Maintenance charges exceeding ₹7,500/month per unit trigger GST compliance workflows. PropPulse auto-flags these to keep you compliant.
        </p>
      </div>
    </Shell>
  );
}
