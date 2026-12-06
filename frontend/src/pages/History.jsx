import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function History() {
  const user = JSON.parse(localStorage.getItem("user") || "null");
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);

  /* ================= NEW MODAL STATE VARIABLES ================= */
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelLeaveId, setCancelLeaveId] = useState(null);
  const [cancelReason, setCancelReason] = useState("");

  // 🎛️ Layout View Switcher Engine
  const [viewMode, setViewMode] = useState(() => {
    return localStorage.getItem("historyDefaultView") || "card";
  });

  // 🔄 Dedicated reactive state to drive instant UI toggle animations
  const [isDefault, setIsDefault] = useState(() => {
    const currentDefault = localStorage.getItem("historyDefaultView");
    return (
      currentDefault === (localStorage.getItem("historyDefaultView") || "card")
    );
  });

  // Keep the toggle switch updated whenever the user swaps view types
  useEffect(() => {
    const currentDefault = localStorage.getItem("historyDefaultView");
    setIsDefault(currentDefault === viewMode);
  }, [viewMode]);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leave-custom/history");
      setLeaves(res.data);
    } catch (err) {
      console.error("❌ Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  /* ================= UPDATED CANCEL LOGIC ================= */
  const handleCancel = (id) => {
    setCancelLeaveId(id);
    setCancelReason("");
    setShowCancelModal(true);
  };

  const confirmCancel = async () => {
    if (!cancelReason.trim()) {
      return alert("Please enter the cancellation reason.");
    }

    try {
      const res = await api.delete(`/leave-custom/cancel/${cancelLeaveId}`, {
        data: {
          cancel_remarks: cancelReason,
        },
      });

      alert(res.data.message);

      setShowCancelModal(false);
      setCancelLeaveId(null);
      setCancelReason("");

      fetchHistory();
    } catch (err) {
      alert(err.response?.data?.message || "Withdrawal failed");
    }
  };

  const canCancel = (leave, logs) => {
    return leave.final_status === "Pending" && (!logs || logs.length === 0);
  };

  /* ================= HELPERS ================= */
  const formatDateTime = (dt) => {
    if (!dt || dt === "-") return null;
    return new Date(dt).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getCustomStageStatus = (leave, idx) => {
    if (leave.final_status === "Rejected") {
      if (idx < leave.current_level) return "approved";
      if (idx === leave.current_level) return "rejected";
      return "pending";
    }
    if (leave.final_status === "Approved") return "approved";
    if (leave.final_status === "Cancelled") return "rejected";
    if (idx < leave.current_level) return "approved";
    if (idx === leave.current_level) return "current";
    return "pending";
  };

  const handleToggleDefaultView = (checked) => {
    if (checked) {
      localStorage.setItem("historyDefaultView", viewMode);
      setIsDefault(true);
    } else {
      localStorage.removeItem("historyDefaultView");
      setIsDefault(false);
    }
  };

  return (
    <div className="gm-dashboard-root">
      <Navbar />
      <div className="gm-main-container">
        <header
          className="gm-glass-header"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "15px",
          }}
        >
          <div className="gm-title-section">
            <h1>Custom Leave History</h1>
            <p>
              Track your applications, assigned approvers, and detailed workflow
              remarks.
            </p>
          </div>

          {/* 🎛️ DYNAMIC LAYOUT CONTROL WORKSPACE TOGGLE */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                background: "#f1f5f9",
                padding: "4px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode("card")}
                style={{
                  padding: "6px 14px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: "600",
                  cursor: "pointer",
                  border: "none",
                  transition: "all 0.2s",
                  background: viewMode === "card" ? "#ffffff" : "transparent",
                  color: viewMode === "card" ? "#0f172a" : "#64748b",
                  boxShadow:
                    viewMode === "card" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                }}
              >
                🎴 Card View
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                style={{
                  padding: "6px 14px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: "600",
                  cursor: "pointer",
                  border: "none",
                  transition: "all 0.2s",
                  background: viewMode === "table" ? "#ffffff" : "transparent",
                  color: viewMode === "table" ? "#0f172a" : "#64748b",
                  boxShadow:
                    viewMode === "table" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                }}
              >
                📊 Grid Excel View
              </button>
            </div>

            {/* 💾 INSTANT REACTION SWITCH TOGGLE CONTAINER */}
            <div
              style={{
                marginTop: "12px",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                userSelect: "none",
              }}
            >
              <label
                htmlFor="defaultViewToggle"
                style={{
                  fontSize: "13px",
                  color: "#475569",
                  cursor: "pointer",
                  fontWeight: "600",
                }}
              >
                Set current view as default
              </label>

              <label
                style={{
                  position: "relative",
                  display: "inline-block",
                  width: "38px",
                  height: "22px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  id="defaultViewToggle"
                  checked={isDefault}
                  onChange={(e) => handleToggleDefaultView(e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                {/* Switch Track Background */}
                <span
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: isDefault ? "#0f172a" : "#cbd5e1",
                    transition:
                      "background-color 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                    borderRadius: "34px",
                    boxShadow: isDefault
                      ? "inset 0 1px 2px rgba(0,0,0,0.15)"
                      : "none",
                  }}
                />
                {/* Switch Handle Knob */}
                <span
                  style={{
                    position: "absolute",
                    height: "16px",
                    width: "16px",
                    left: "3px",
                    bottom: "3px",
                    backgroundColor: "white",
                    transition: "transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                    borderRadius: "50%",
                    transform: isDefault ? "translateX(16px)" : "translateX(0)",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                  }}
                />
              </label>
            </div>
          </div>

          <div className="gm-status-badge">
            <strong>{leaves.length}</strong> Workflow Records
          </div>
        </header>

        {loading ? (
          <div className="gm-loader-wrapper">
            <div className="gm-spinner"></div>
            <p>Loading records...</p>
          </div>
        ) : leaves.length === 0 ? (
          <div
            className="gm-modern-card"
            style={{ textAlign: "center", padding: "40px" }}
          >
            <p style={{ color: "#64748b", margin: 0 }}>
              No leave records found.
            </p>
          </div>
        ) : viewMode === "table" ? (
          /* ==================================================
              📊 EXCEL SPREADSHEET TABULAR DATA VIEW MODE
             ================================================== */
          <div
            style={{
              background: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              overflowX: "auto",
              boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
                fontSize: "13px",
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "#f8fafc",
                    borderBottom: "2px solid #e2e8f0",
                    color: "#475569",
                  }}
                >
                  <th style={{ padding: "12px 16px" }}>Dates</th>
                  <th style={{ padding: "12px 16px" }}>Duration</th>
                  <th style={{ padding: "12px 16px" }}>
                    Reason & Assignment Meta
                  </th>
                  <th style={{ padding: "12px 16px" }}>
                    Workflow Tracking Steps
                  </th>
                  <th style={{ padding: "12px 16px" }}>Global Status</th>
                  <th style={{ padding: "12px 16px", textAlign: "center" }}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave) => {
                  const flow = leave.flow || [];
                  const logs =
                    typeof leave.approval_logs === "string"
                      ? JSON.parse(leave.approval_logs || "[]")
                      : leave.approval_logs || [];

                  return (
                    <tr
                      key={leave.id}
                      style={{
                        borderBottom: "1px solid #f1f5f9",
                        verticalAlign: "top",
                      }}
                    >
                      <td style={{ padding: "16px", whiteSpace: "nowrap" }}>
                        <div>
                          <b>Start:</b>{" "}
                          {new Date(leave.from_date).toLocaleDateString(
                            "en-GB",
                            { day: "2-digit", month: "short", year: "numeric" },
                          )}
                        </div>
                        <div>
                          <b>End:</b>{" "}
                          {new Date(leave.to_date).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                      </td>
                      <td
                        style={{
                          padding: "16px",
                          fontWeight: "700",
                          color: "#4f46e5",
                        }}
                      >
                        {leave.days || 0} Days
                      </td>
                      <td style={{ padding: "16px", maxWidth: "260px" }}>
                        <div
                          style={{
                            fontStyle: "italic",
                            color: "#334155",
                            marginBottom: "4px",
                          }}
                        >
                          "{leave.reason}"
                        </div>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "#64748b",
                            marginBottom: "6px",
                          }}
                        >
                          📍 {leave.region || "-"} | 🏢 {leave.project || "-"}
                        </div>

                        {/* Table View inline cancellation meta info fallback */}
                        {leave.final_status === "Cancelled" && (
                          <div
                            style={{
                              marginTop: "6px",
                              padding: "6px 10px",
                              borderRadius: "6px",
                              border: "1px solid #ffa39e",
                              background: "#fff1f0",
                              fontSize: "11px",
                            }}
                          >
                            <span
                              style={{
                                color: "#cf1322",
                                fontWeight: "700",
                                display: "block",
                              }}
                            >
                              ❌ Cancelled Context
                            </span>
                            <b>By:</b> {leave.cancelled_by_name || "Unknown"}
                            <br />
                            <b>Remarks:</b> {leave.cancel_remarks || "-"}
                            <br />
                            <b>On:</b>{" "}
                            {leave.cancelled_on
                              ? new Date(leave.cancelled_on).toLocaleString(
                                  "en-GB",
                                )
                              : "-"}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "16px", minWidth: "240px" }}>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                          }}
                        >
                          {flow.map((stage, idx) => {
                            const log = logs.find(
                              (l) =>
                                l.role === stage.role &&
                                String(l.user) === String(stage.user),
                            );
                            const stepState = getCustomStageStatus(leave, idx);

                            return (
                              <div
                                key={idx}
                                style={{
                                  fontSize: "11px",
                                  color:
                                    stepState === "approved"
                                      ? "#16a34a"
                                      : stepState === "rejected"
                                        ? "#dc2626"
                                        : stepState === "current"
                                          ? "#2563eb"
                                          : "#94a3b8",
                                }}
                              >
                                {stepState === "approved" && "✓ "}
                                {stepState === "rejected" && "✕ "}
                                {stepState === "current" && "⏳ "}
                                {stepState === "pending" && "⚪ "}
                                <b>{stage.role}:</b>{" "}
                                {log?.name || stage.name || "Unassigned"}{" "}
                                {log?.comment && `("${log.comment}")`}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td style={{ padding: "16px" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "4px 8px",
                            borderRadius: "4px",
                            fontSize: "11px",
                            fontWeight: "700",
                            background:
                              leave.final_status === "Approved"
                                ? "#dcfce7"
                                : leave.final_status === "Rejected" ||
                                    leave.final_status === "Cancelled"
                                  ? "#fee2e2"
                                  : "#fef9c3",
                            color:
                              leave.final_status === "Approved"
                                ? "#15803d"
                                : leave.final_status === "Rejected" ||
                                    leave.final_status === "Cancelled"
                                  ? "#b91c1c"
                                  : "#a16207",
                          }}
                        >
                          {leave.final_status?.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: "16px", textAlign: "center" }}>
                        {canCancel(leave, logs) ? (
                          <button
                            onClick={() => handleCancel(leave.id)}
                            style={{
                              background: "#fee2e2",
                              color: "#ef4444",
                              border: "1px solid #fca5a5",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              fontSize: "12px",
                              fontWeight: "600",
                              cursor: "pointer",
                              transition: "all 0.2s",
                            }}
                            onMouseOver={(e) =>
                              (e.target.style.background = "#fecaca")
                            }
                            onMouseOut={(e) =>
                              (e.target.style.background = "#fee2e2")
                            }
                          >
                            Withdraw
                          </button>
                        ) : (
                          <span style={{ color: "#94a3b8", fontSize: "12px" }}>
                            Locked
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* ==================================================
              🎴 MODERN CARDS VIEW GRID SYSTEM
             ================================================== */
          <div className="gm-cards-grid">
            {leaves.map((leave) => {
              const flow = leave.flow || [];
              const logs =
                typeof leave.approval_logs === "string"
                  ? JSON.parse(leave.approval_logs || "[]")
                  : leave.approval_logs || [];

              return (
                <div
                  key={leave.id}
                  className={`gm-modern-card history-card-border ${leave.final_status.toLowerCase()}`}
                >
                  <div className="gm-card-top">
                    <div className="gm-user-info">
                      <div className="gm-avatar-glow">
                        {new Date(leave.from_date).getDate()}
                      </div>
                      <div>
                        <h4>
                          {new Date(leave.from_date).toLocaleDateString(
                            "en-GB",
                            { month: "long", year: "numeric" },
                          )}
                        </h4>
                        <span
                          className={`status-pill ${leave.final_status.toLowerCase()}`}
                        >
                          {leave.final_status}
                        </span>
                      </div>
                    </div>

                    {/* Format applied date beautifully (e.g., "15 Jul 2026, 02:30 PM") */}
                    <div
                      className="gm-duration-pill"
                      style={{ fontSize: "12px", color: "#64748b" }}
                    >
                      📅 Applied:{" "}
                      {leave.applied_on
                        ? new Date(leave.applied_on).toLocaleString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          })
                        : "N/A"}
                    </div>

                    <div className="gm-duration-pill">
                      {leave.days || 0} Days
                    </div>
                  </div>

                  <div className="gm-date-range">
                    <div className="date-block">
                      <label>Start</label>
                      <span>
                        {new Date(leave.from_date).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                    </div>
                    <div className="date-separator">→</div>
                    <div className="date-block">
                      <label>End</label>
                      <span>
                        {new Date(leave.to_date).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="gm-reason-box">
                    <label>Request Reason</label>
                    <p>{leave.reason}</p>
                  </div>

                  <div
                    className="gm-info-row-inline"
                    style={{ display: "flex", gap: "15px", marginTop: "15px" }}
                  >
                    <div
                      className="gm-reason-box"
                      style={{ flex: 1, marginTop: 0 }}
                    >
                      <h3>Location📍</h3>
                      <p>{leave.region}</p>
                    </div>
                    <div
                      className="gm-reason-box"
                      style={{ flex: 1, marginTop: 0 }}
                    >
                      <h3>Project 🏢</h3>
                      <p>{leave.project}</p>
                    </div>
                  </div>

                  <div className="history-timeline-container">
                    <label className="timeline-title">
                      Approval Sequence & Remarks
                    </label>
                    <div className="history-stepper-vertical">
                      {flow.map((stage, idx) => {
                        const log = logs.find(
                          (l) =>
                            l.role === stage.role &&
                            String(l.user) === String(stage.user),
                        );
                        const status = getCustomStageStatus(leave, idx);
                        const actionTime = formatDateTime(log?.time);

                        return (
                          <div key={idx} className={`stepper-row ${status}`}>
                            <div className="stepper-left">
                              <div className="stepper-dot">
                                {status === "approved" && "✓"}
                                {status === "rejected" && "✕"}
                                {status === "current" && "⏳"}
                              </div>
                              {idx !== flow.length - 1 && (
                                <div className="stepper-line"></div>
                              )}
                            </div>
                            <div className="stepper-right">
                              <div className="stepper-head">
                                <strong>{stage.role}</strong>
                                <span className="approver-name">
                                  👤 {log?.name || stage.name || "Not Assigned"}
                                </span>
                              </div>
                              {actionTime && (
                                <div className="stepper-time">{actionTime}</div>
                              )}
                              <div className="stepper-comment">
                                {log?.comment ? (
                                  `"${log.comment}"`
                                ) : (
                                  <span className="no-comment">
                                    No remarks provided
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Operational Cancellation Information Block Container */}
                  {leave.final_status === "Cancelled" && (
                    <div
                      className="gm-reason-box"
                      style={{
                        marginTop: "15px",
                        border: "1px solid #ff4d4f",
                        background: "#fff2f0",
                      }}
                    >
                      <h3 style={{ color: "#cf1322" }}>❌ Leave Cancelled</h3>
                      <p style={{ margin: "4px 0" }}>
                        <strong>Cancelled By:</strong>{" "}
                        {leave.cancelled_by_name || "Unknown"}
                      </p>
                      <p style={{ margin: "4px 0" }}>
                        <strong>Reason:</strong> {leave.cancel_remarks || "-"}
                      </p>
                      <p style={{ margin: "4px 0" }}>
                        <strong>Cancelled On:</strong>{" "}
                        {leave.cancelled_on
                          ? new Date(leave.cancelled_on).toLocaleString("en-GB")
                          : "-"}
                      </p>
                    </div>
                  )}

                  {/* 🗑️ WITHDRAW BUTTON ACTION TRIGGER */}
                  {canCancel(leave, logs) && (
                    <div
                      style={{
                        marginTop: "20px",
                        borderTop: "1px solid #eee",
                        paddingTop: "15px",
                      }}
                    >
                      <button
                        className="btn-withdraw-modern"
                        onClick={() => handleCancel(leave.id)}
                        style={{
                          width: "100%",
                          padding: "10px",
                          borderRadius: "8px",
                          border: "1px solid #ff4d4f",
                          background: "white",
                          color: "#ff4d4f",
                          fontWeight: "600",
                          cursor: "pointer",
                          transition: "all 0.3s ease",
                        }}
                        onMouseOver={(e) =>
                          (e.target.style.background = "#fff1f0")
                        }
                        onMouseOut={(e) =>
                          (e.target.style.background = "white")
                        }
                      >
                        🗑️ Withdraw Request
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== 4. ADD THE POPUP MODAL ==================== */}
        {showCancelModal && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.5)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 9999,
            }}
          >
            <div
              style={{
                width: "450px",
                background: "#fff",
                borderRadius: "10px",
                padding: "25px",
                boxShadow:
                  "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
              }}
            >
              <h2 style={{ marginTop: 0, color: "#1e293b" }}>
                Withdraw Leave Application
              </h2>

              <p
                style={{
                  color: "#64748b",
                  fontSize: "14px",
                  lineHeight: "1.5",
                }}
              >
                Please provide the reason for withdrawing this leave
                application.
              </p>

              <textarea
                rows={5}
                style={{
                  width: "100%",
                  padding: "10px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  resize: "vertical",
                  fontFamily: "inherit",
                  fontSize: "14px",
                  outline: "none",
                }}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Enter cancellation reason..."
              />

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  marginTop: "20px",
                }}
              >
                <button
                  onClick={() => setShowCancelModal(false)}
                  style={{
                    padding: "10px 18px",
                    cursor: "pointer",
                    background: "#f1f5f9",
                    color: "#475569",
                    border: "none",
                    borderRadius: "6px",
                    fontWeight: "600",
                  }}
                >
                  Close
                </button>

                <button
                  onClick={confirmCancel}
                  style={{
                    padding: "10px 18px",
                    background: "#ef4444",
                    color: "#fff",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontWeight: "600",
                  }}
                >
                  Withdraw
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
