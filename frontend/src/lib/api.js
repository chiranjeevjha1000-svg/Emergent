import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

const TOKEN_KEY = "proppulse_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

export const api = axios.create({
  baseURL: API,
  withCredentials: true,
});

api.interceptors.request.use((cfg) => {
  const t = getToken();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

export function formatErr(err) {
  const d = err?.response?.data?.detail;
  if (!d) return err?.message || "Something went wrong";
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e) => e?.msg || JSON.stringify(e)).join(" ");
  return JSON.stringify(d);
}

export const CATEGORIES = ["Plumbing", "HVAC", "Appliance Repair", "Electrical"];

export function priorityClass(p) {
  if (p === "High") return "pp-badge pp-badge-high";
  if (p === "Medium") return "pp-badge pp-badge-medium";
  return "pp-badge pp-badge-low";
}

export function statusLabel(s) {
  return {
    reported: "Reported",
    triaged: "Triaged",
    vendor_dispatched: "Vendor Dispatched",
    in_progress: "In Progress",
    resolved: "Resolved",
  }[s] || s;
}

export function fmtTime(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch { return iso; }
}

export function slaInfo(wo) {
  // 24h target — computed only for non-resolved tickets
  if (!wo || wo.status === "resolved" || !wo.created_at) return null;
  try {
    const start = new Date(wo.created_at).getTime();
    const elapsedHrs = (Date.now() - start) / 3600000;
    const remainingHrs = 24 - elapsedHrs;
    if (remainingHrs > 6) return { label: "On Track", cls: "pp-badge pp-badge-low", hrs: Math.round(remainingHrs) };
    if (remainingHrs > 0) return { label: `SLA ${Math.round(remainingHrs)}h left`, cls: "pp-badge pp-badge-medium", hrs: Math.round(remainingHrs) };
    return { label: `SLA breached +${Math.round(-remainingHrs)}h`, cls: "pp-badge pp-badge-high", hrs: Math.round(-remainingHrs) };
  } catch { return null; }
}

export function fileUrl(path) {
  return `${API}/files/${path}`;
}
