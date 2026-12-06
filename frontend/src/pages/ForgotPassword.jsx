import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../services/api";

export default function ForgotPassword() {
  const [empid, setEmpid] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false); // State to handle visibility
  const navigate = useNavigate();

const sendOTP = async () => {
  if (!empid) return alert("Please enter your Employee ID");

  setLoading(true);

  try {
    const res = await api.post("/auth/forgot-password", {
      empid,
    });

    const { email, phone, emailSent, whatsappSent } = res.data;

    let message = "";

    if (emailSent && whatsappSent) {
      message =
        `OTP sent successfully!\n\n` +
        `📧 Email: ${email}\n` +
        `📱 WhatsApp: ${phone}`;
    } else if (emailSent) {
      message =
        `OTP sent successfully!\n\n` +
        `📧 Email: ${email}\n` +
        `⚠️ WhatsApp OTP could not be sent.`;
    } else if (whatsappSent) {
      message =
        `OTP sent successfully!\n\n` +
        `📱 WhatsApp: ${phone}\n` +
        `⚠️ Email OTP could not be sent.`;
    } else {
      message = "Failed to send OTP.";
    }

    alert(message);

    setStep(2);
  } catch (err) {
    alert(err.response?.data?.message || "Failed to send OTP");
  } finally {
    setLoading(false);
  }
};


  const resetPassword = async () => {
    if (!otp || !newPassword) return alert("Please fill all fields");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { empid, otp, newPassword });
      alert("Password reset successful");
      navigate("/");
    } catch (err) {
      alert(err.response?.data?.message || "Reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="login-header">
          <h2>{step === 1 ? "Reset Password" : "Secure Reset"}</h2>
          <p>
            {step === 1
              ? "We'll send a code to your registered email"
              : "Enter the 6-digit code and choose a new password"}
          </p>
        </div>

        <div className="login-form">
          {step === 1 ? (
            <div className="form-group">
              <label>Employee ID</label>
              <input
                type="text"
                placeholder="e.g. EMP101"
                value={empid}
                onChange={(e) => setEmpid(e.target.value)}
              />
              <button
                className="login-btn"
                style={{ marginTop: "1.5rem" }}
                onClick={sendOTP}
                disabled={loading}
              >
                {loading ? "Sending OTP..." : "Get Verification Code"}
              </button>
            </div>
          ) : (
            <>
              <div className="form-group">
                <label>Verification Code</label>
                <input
                  type="text"
                  placeholder="000000"
                  style={{
                    textAlign: "center",
                    letterSpacing: "8px",
                    fontWeight: "bold",
                  }}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  maxLength="6"
                />
              </div>

              <div className="form-group">
                <label>New Password</label>

                {/* MATCHED IMPLEMENTATION FROM LOGIN SCREEN */}
                <div
                  className="password-input-wrapper"
                  style={{
                    position: "relative",
                    width: "100%",
                    display: "block",
                  }}
                >
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    style={{
                      width: "100%",
                      paddingRight: "44px",
                      boxSizing: "border-box",
                      display: "block",
                    }}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    tabIndex={-1}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    style={{
                      position: "absolute",
                      right: "12px",
                      top: "36%" /* Exactly matched height alignment nudge */,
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
                    onMouseOver={(e) =>
                      (e.currentTarget.style.color = "#4b5563")
                    }
                    onMouseOut={(e) =>
                      (e.currentTarget.style.color = "#9ca3af")
                    }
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

              <button
                className="login-btn"
                onClick={resetPassword}
                disabled={loading}
              >
                {loading ? "Updating..." : "Update Password"}
              </button>
            </>
          )}

          <div
            className="login-footer"
            style={{ border: "none", marginTop: "1rem" }}
          >
            <Link
              to="/"
              style={{
                color: "#64748b",
                textDecoration: "none",
                fontSize: "0.9rem",
                fontWeight: "600",
              }}
            >
              ← Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
