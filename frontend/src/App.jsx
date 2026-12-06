import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import Dashboard from "./pages/Dashboard";
import Leave from "./pages/Leave";
import Manager from "./pages/Manager";
import History from "./pages/History";
import Admin from "./pages/Admin";
import HR from "./pages/HR";
import GM from "./pages/GM";
import Director from "./pages/Director";
import SetHierarchy from "./pages/SetHierarchy";
import HOD from "./pages/HOD";
import Help from "./pages/Help";
import TaggedLeaves from "./pages/TaggedLeaves";
import TeamLeaves from "./pages/TeamLeaves";
import api from "./services/api";
import SystemMonitoring from "./pages/SystemMonitoring";

import { useEffect } from "react";
import "./App.css";

function App() {
  const user = JSON.parse(localStorage.getItem("user") || "null");

  // ✅ UPDATED: Analytics access restricted to operational roles only
  const canAccessAnalytics =
    user &&
    [
      "Manager",
      "HR",
      "GM",
      "Director",
      "HOD",
      "Project Manager",
      "Project Director",
    ].includes(user.role);

    useEffect(() => {
  if (!user) return;

  let inactivityTimer;

  const setupAutoLogout = async () => {
    try {
      const res = await api.get("/admin/settings/tagging");

      const logoutMinutes =
        Number(res.data.auto_logout_minutes) || 10;

      console.log(
        "Auto Logout Minutes:",
        logoutMinutes
      );

      const resetTimer = () => {
        clearTimeout(inactivityTimer);

        inactivityTimer = setTimeout(() => {
          alert("Session expired due to inactivity");

          localStorage.clear();

          window.location.href = "/";
        }, logoutMinutes * 60 * 1000);
      };

      resetTimer();

      window.addEventListener("mousemove", resetTimer);
      window.addEventListener("click", resetTimer);
      window.addEventListener("keydown", resetTimer);
      window.addEventListener("scroll", resetTimer);
    } catch (err) {
      console.error("Auto logout setup failed", err);
    }
  };

  setupAutoLogout();

  return () => {
    clearTimeout(inactivityTimer);
  };
}, [user]);
 
  return (
    <Routes>
  {/* ================= PUBLIC ROUTES ================= */}
  <Route path="/" element={<Login />} />
  <Route path="/forgot-password" element={<ForgotPassword />} />

  {/* ================= GENERAL PROTECTED ROUTES ================= */}
  <Route
    path="/dashboard"
    element={user ? <Dashboard /> : <Navigate to="/" />}
  />

  {/* Protected from Admin/SuperAdmin manual URL access */}
  <Route 
    path="/leave" 
    element={
      user ? (
        ["Admin", "SuperAdmin"].includes(user.role) ? (
          <Navigate to="/admin" replace />
        ) : (
          <Leave />
        )
      ) : (
        <Navigate to="/" />
      )
    } 
  />

  {/* Protected from Admin/SuperAdmin manual URL access */}
  <Route
    path="/history"
    element={
      user ? (
        ["Admin", "SuperAdmin"].includes(user.role) ? (
          <Navigate to="/admin" replace />
        ) : (
          <History />
        )
      ) : (
        <Navigate to="/" />
      )
    }
  />
  
  <Route path="/help" element={<Help />} />

  {/* ================= MANAGER ================= */}
  <Route
    path="/manager"
    element={
      user && user.role === "Manager" ? (
        <Manager />
      ) : (
        <Navigate to="/dashboard" />
      )
    }
  />

  {/* ================= HR ================= */}
  <Route
    path="/hr"
    element={
      user && user.role === "HR" ? <HR /> : <Navigate to="/dashboard" />
    }
  />

  {/* ================= GM ================= */}
  <Route
    path="/gm"
    element={
      user && user.role === "GM" ? <GM /> : <Navigate to="/dashboard" />
    }
  />

  {/* ================= DIRECTOR ================= */}
  <Route
    path="/director"
    element={
      user && user.role === "Director" ? (
        <Director />
      ) : (
        <Navigate to="/dashboard" />
      )
    }
  />
  <Route
    path="/tagged-leaves"
    element={user ? <TaggedLeaves /> : <Navigate to="/" />}
  />

  <Route path="/team-leaves" element={<TeamLeaves />} />

  {/* ================= HOD ================= */}
  <Route
    path="/hod"
    element={
      user && user.role === "HOD" ? <HOD /> : <Navigate to="/dashboard" />
    }
  />

  <Route
  path="/system-monitoring"
  element={
    user?.role === "SuperAdmin"
      ? <SystemMonitoring />
      : <Navigate to="/" />
  }
/>

  {/* ================= ADMIN PANEL ================= */}
  <Route
    path="/admin"
    element={
      user && (user.role === "Admin" || user.role === "SuperAdmin") ? (
        <Admin />
      ) : (
        <Navigate to="/dashboard" />
      )
    }
  />

  {/* ================= SET HIERARCHY SINGLE ================= */}
  <Route
    path="/set-hierarchy/:empid"
    element={
      user && (user.role === "Admin" || user.role === "SuperAdmin") ? (
        <SetHierarchy />
      ) : (
        <Navigate to="/admin" />
      )
    }
  />

  {/* ================= SET HIERARCHY BULK ================= */}
  <Route
    path="/set-hierarchy"
    element={
      user && (user.role === "Admin" || user.role === "SuperAdmin") ? (
        <SetHierarchy />
      ) : (
        <Navigate to="/admin" />
      )
    }
  />

  {/* ================= FALLBACK ================= */}
  <Route path="*" element={<Navigate to={user ? "/dashboard" : "/"} />} />
</Routes>
  );
}

export default App;
