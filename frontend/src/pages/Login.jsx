import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../services/api";
import emslogo from "../assets/ems-logo.png";

export default function Login() {
  const [empid, setEmpid] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const login = async () => {
    if (!empid || !password) {
      return alert("Please enter both Employee ID and Password");
    }

    setLoading(true);

    try {
      const res = await api.post("/auth/login", { empid, password });

      localStorage.setItem("token", res.data.token);

      const userData = res.data.user;
      localStorage.setItem("user", JSON.stringify(userData));

      window.location.replace("/dashboard");
    } catch (err) {
      const errorMsg =
        err.response?.data?.message ||
        "Authentication failed. Please check your credentials.";
      alert(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") login();
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo">
            <img src={emslogo} alt="EMS Logo" />
            <h5 className="company-name">Om Sai Intex Pvt Ltd.</h5>
          </div>
          <h2>Welcome Back</h2>
          <p>Sign in to manage your leave workflow</p>
        </div>

        <div className="login-form" onKeyDown={handleKeyPress}>
          <div className="form-group">
            <label>Employee ID</label>
            <input
              type="text"
              value={empid}
              onChange={(e) => setEmpid(e.target.value)}
              placeholder="e.g. EMP101"
              autoFocus
            />
          </div>

          <div className="form-group">
            <div className="label-row">
              <label>Password</label>
              <Link to="/forgot-password">Forgot Password?</Link>
            </div>

            {/* FORCE RELATIVE CONTEXT & BLOCK LAYOUT */}
            <div
              className="password-input-wrapper"
              style={{
                position: "relative",
                width: "100%",
                display: "block" /* Overrides flexbox layouts if present */,
              }}
            >
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Your Password"
                style={{
                  width: "100%",
                  paddingRight: "44px" /* Leaves exact room for the icon */,
                  boxSizing: "border-box",
                  display: "block",
                }}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showPassword ? "Hide password" : "Show password"}
                style={{
                  position: "absolute",
                  right: "12px",

                  /* We shift the icon to 45% from the top (instead of 50%) 
    to manually pull it up slightly and counteract input padding issues.
  */
                  top: "36%",
                  transform: "translateY(-50%)",

                  background: "transparent",
                  border: "none",
                  outline: "none",
                  boxShadow: "none",
                  padding: "0",
                  margin: "0",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#9ca3af",
                  height: "24px",
                  width: "24px",
                  WebkitTapHighlightColor: "transparent",
                }}
                onMouseOver={(e) => (e.currentTarget.style.color = "#4b5563")}
                onMouseOut={(e) => (e.currentTarget.style.color = "#9ca3af")}
              >
                {showPassword ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button className="login-btn" onClick={login} disabled={loading}>
            {loading ? (
              <div className="btn-loader-content">
                <span className="spinner-mini"></span> Authenticating...
              </div>
            ) : (
              "Sign In"
            )}
          </button>
        </div>

        <div className="login-footer">
          <p>© 2026 Employee Management System</p>
          {/* <small>Your Company name</small> */}
        </div>
      </div>
    </div>
  );
}
