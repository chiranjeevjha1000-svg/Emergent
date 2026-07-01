import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import TenantLogin from "./pages/TenantLogin";
import TenantHome from "./pages/TenantHome";
import TenantRegister from "./pages/TenantRegister";
import VendorLogin from "./pages/VendorLogin";
import VendorHome from "./pages/VendorHome";
import Schedules from "./pages/Schedules";
import Dashboard from "./pages/Dashboard";
import WorkOrderDetail from "./pages/WorkOrderDetail";
import Vendors from "./pages/Vendors";
import Units from "./pages/Units";
import Ledger from "./pages/Ledger";
import TenantPortal from "./pages/TenantPortal";
import "./App.css";

function Protected({ children, role }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-neutral-500">Loading…</div>;
  if (!user) return <Navigate to={role === "tenant" ? "/tenant/login" : "/login"} replace />;
  if (role && user.role !== role) {
    return <Navigate to={user.role === "tenant" ? "/tenant" : "/dashboard"} replace />;
  }
  return children;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/tenant/login" element={<TenantLogin />} />
          <Route path="/tenant/register" element={<TenantRegister />} />
          <Route path="/tenant" element={<Protected role="tenant"><TenantHome /></Protected>} />
          <Route path="/vendor/login" element={<VendorLogin />} />
          <Route path="/vendor" element={<Protected role="vendor"><VendorHome /></Protected>} />
          <Route path="/dashboard" element={<Protected role="landlord"><Dashboard /></Protected>} />
          <Route path="/schedules" element={<Protected role="landlord"><Schedules /></Protected>} />
          <Route path="/work-orders/:id" element={<Protected role="landlord"><WorkOrderDetail /></Protected>} />
          <Route path="/vendors" element={<Protected role="landlord"><Vendors /></Protected>} />
          <Route path="/units" element={<Protected role="landlord"><Units /></Protected>} />
          <Route path="/ledger" element={<Protected role="landlord"><Ledger /></Protected>} />
          <Route path="/report/:token" element={<TenantPortal />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
