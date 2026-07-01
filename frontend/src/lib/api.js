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

export function fileUrl(path) {
  return `${API}/files/${path}`;
}
