import { useNavigate, Link, useLocation } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import api from "../services/api";
import emslogo from "../assets/ems-logo.png";

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem("user") || "null");

  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const dropdownRef = useRef();

  const logout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    navigate("/");
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location]);

  if (!user) return null;

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      return alert("Please fill all fields");
    }
    if (newPassword !== confirmPassword) {
      return alert("New passwords do not match");
    }

    try {
      await api.post("/auth/change-password", { oldPassword, newPassword });
      alert("Password changed successfully");
      setShowPasswordModal(false);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      alert(err.response?.data?.message || "Password change failed");
    }
  };

  return (
    <>
      <nav className="navbar">
        <div className="nav-container">
          <div className="nav-logo" onClick={() => navigate("/dashboard")}>
            <img src={emslogo} alt="Logo" />
            <h5 className="company-name">Employee Management System</h5>
          </div>

          <div
            className={`hamburger ${menuOpen ? "active" : ""}`}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span className="bar"></span>
            <span className="bar"></span>
            <span className="bar"></span>
          </div>

          <div className={`nav-links ${menuOpen ? "show" : ""}`}>
            <Link
              className={`nav-link ${location.pathname === "/dashboard" ? "active" : ""}`}
              to="/dashboard"
            >
              Dashboard
            </Link>

            {/* Apply & History - Hide for Admin and SuperAdmin */}
            {!["Admin", "SuperAdmin"].includes(user.role) && (
              <>
                <Link
                  className={`nav-link ${location.pathname === "/leave" ? "active" : ""}`}
                  to="/leave"
                >
                  Apply
                </Link>

                <Link
                  className={`nav-link ${location.pathname === "/history" ? "active" : ""}`}
                  to="/history"
                >
                  History
                </Link>
              </>
            )}

            {/* Added Tagged Leaves based on roles condition */}
            {["Employee", "Manager", "HOD", "HR", "GM", "Director"].includes(
              user.role,
            ) && (
              <Link
                className={`nav-link ${location.pathname === "/tagged-leaves" ? "active" : ""}`}
                to="/tagged-leaves"
              >
                Tagged Leaves
              </Link>
            )}

            {/* Workflow Approval Routes */}
            {user.role === "Manager" && (
              <Link className="nav-link" to="/manager">
                Approvals
              </Link>
            )}
            {user.role === "HOD" && (
              <Link className="nav-link" to="/hod">
                Approvals
              </Link>
            )}
            {user.role === "HR" && (
              <Link className="nav-link" to="/hr">
                Approvals
              </Link>
            )}
            {user.role === "GM" && (
              <Link className="nav-link" to="/gm">
                Approvals
              </Link>
            )}
            {user.role === "Director" && (
              <Link className="nav-link" to="/director">
                Approvals
              </Link>
            )}
            {/* Team Leaves - For Approvers Only */}
            {["Manager", "HOD", "HR", "GM", "Director"].includes(user.role) && (
              <Link
                className={`nav-link ${
                  location.pathname === "/team-leaves" ? "active" : ""
                }`}
                to="/team-leaves"
              >
                Status
              </Link>
            )}

            {/* Admin Panel - Only for Admin and SuperAdmin */}
            {(user.role === "Admin" || user.role === "SuperAdmin") && (
              <Link className="nav-link admin-pill" to="/admin">
                Admin Panel
              </Link>
            )}

            {/* Help Button - Only visible inside hamburger menu on Mobile */}
            <button
              className="help-btn mobile-only-help"
              onClick={() => navigate("/help")}
            >
              <span>❓</span> Help Center
            </button>
          </div>

          <div className="nav-right" ref={dropdownRef}>
            {/* Help Button - Visible on Desktop only */}
            <button
              className="help-btn desktop-only-help"
              onClick={() => navigate("/help")}
              title="Help Center"
            >
              <span>❓</span>
              <span>Help</span>
            </button>

            {/* Profile Section */}
            <div className="nav-user" onClick={() => setOpen(!open)}>
              <div className="nav-avatar">
                {user.empname?.charAt(0).toUpperCase()}
              </div>
              <span className="nav-username">
                {user.empname?.split(" ")[0]}
              </span>
              <span style={{ fontSize: "10px", marginLeft: "4px" }}>▼</span>
            </div>

            {/* Dropdown Menu */}
            {open && (
              <div className="nav-dropdown">
                <div className="dropdown-header">
                  <p className="user-name">{user.empname}</p>
                  <p className="user-role">{user.role}</p>
                </div>
                <div className="dropdown-divider"></div>
                <button
                  className="dropdown-item"
                  onClick={() => setShowPasswordModal(true)}
                >
                  Change Password
                </button>
                <button className="dropdown-item logout-btn" onClick={logout}>
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div
          className="surface-overlay"
          onClick={() => setShowPasswordModal(false)}
        >
          <div className="surface-modal" onClick={(e) => e.stopPropagation()}>
            <header className="modal-surface-header">
              <div className="modal-status-badge">🔐</div>
              <h3 className="modal-surface-title">Modify Credentials</h3>
              <p className="modal-surface-subtitle">
                Maintain your account security standards
              </p>
              <button
                className="modal-dismiss-trigger"
                onClick={() => setShowPasswordModal(false)}
                aria-label="Close modal"
              >
                ✕
              </button>
            </header>

            {/* This scrollable wrapper keeps form elements from pushing buttons off-screen */}
            <div className="modal-scrollable-body">
              <div className="field-stack">
                <div className="interactive-field">
                  <label className="field-label">Current Password</label>
                  <input
                    type="password"
                    className="field-element"
                    placeholder="••••••••"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                  />
                </div>

                <div className="interactive-field">
                  <label className="field-label">New Password</label>
                  <input
                    type="password"
                    className="field-element"
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>

                <div className="interactive-field">
                  <label className="field-label">Confirm New Password</label>
                  <input
                    type="password"
                    className="field-element"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <footer className="modal-surface-footer">
              <button
                className="action-trigger secondary-trigger"
                onClick={() => setShowPasswordModal(false)}
              >
                Cancel
              </button>
              <button
                className="action-trigger primary-trigger"
                onClick={handleChangePassword}
              >
                Update Password
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
