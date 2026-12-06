import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function TaggedLeaves() {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [settings, setSettings] = useState({});
  
  // 🎛️ Layout View Switcher Engine ("card" or "table")
  const [viewMode, setViewMode] = useState("card");

  useEffect(() => {
    fetchLeaves();
    fetchSettings();
  }, []);

  const fetchLeaves = async () => {
    try {
      const res = await api.get("/leave-custom/tagged");
      console.log("TAGEED LEAVES API:",res.data);
      setLeaves(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await api.get("/admin/settings/tagging");
      setSettings(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCancel = async () => {
    if (!remarks.trim()) {
      return alert("Cancellation remarks required");
    }

    try {
      const res = await api.put(
        `/leave-custom/tagged-cancel/${selectedLeave.id}`,
        { remarks }
      );

      alert(res.data.message);
      setSelectedLeave(null);
      setRemarks("");
      fetchLeaves();
    } catch (err) {
      alert(err.response?.data?.message || "Cancellation failed");
    }
  };

  return (
    <div className="gm-dashboard-root">
      <Navbar />

      <div className="gm-main-container">
        <header className="gm-glass-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
          <div>
            <h1>Tagged Leaves</h1>
            <p>Leaves shared with you for review visibility.</p>
          </div>

          {/* 🎛️ MODERN LAYOUT SWITCH PANEL */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "#f1f5f9", padding: "4px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
            <button 
              type="button"
              onClick={() => setViewMode("card")}
              style={{ padding: "6px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: "600", cursor: "pointer", border: "none", transition: "all 0.2s", background: viewMode === "card" ? "#ffffff" : "transparent", color: viewMode === "card" ? "#0f172a" : "#64748b", boxShadow: viewMode === "card" ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}
            >
              🎴 Card View
            </button>
            <button 
              type="button"
              onClick={() => setViewMode("table")}
              style={{ padding: "6px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: "600", cursor: "pointer", border: "none", transition: "all 0.2s", background: viewMode === "table" ? "#ffffff" : "transparent", color: viewMode === "table" ? "#0f172a" : "#64748b", boxShadow: viewMode === "table" ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}
            >
              📊 Grid Excel View
            </button>
          </div>

          <div className="gm-status-badge">
            {leaves.length} Records
          </div>
        </header>

        {loading ? (
          <div className="gm-loader-wrapper">
            <div className="gm-spinner"></div>
          </div>
        ) : leaves.length === 0 ? (
          <div className="gm-empty-state">
            <h3>No tagged leaves found</h3>
          </div>
        ) : viewMode === "table" ? (

          /* ==================================================
              📊 EXCEL / GRID TABULAR SUMMARY LAYOUT
             ================================================== */
          <div style={{ background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", overflowX: "auto", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                  <th style={{ padding: "12px 16px" }}>Employee Details</th>
                  <th style={{ padding: "12px 16px" }}>Leave Window</th>
                  <th style={{ padding: "12px 16px" }}>Duration</th>
                  <th style={{ padding: "12px 16px" }}>Reason & Operational Context</th>
                  <th style={{ padding: "12px 16px" }}>Tagged Info Context</th>
                  <th style={{ padding: "12px 16px" }}>Status Logs</th>
                  <th style={{ padding: "12px 16px", textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave) => {
                  return (
                    <tr key={leave.id} style={{ borderBottom: "1px solid #f1f5f9", verticalAlign: "top" }}>
                      <td style={{ padding: "16px" }}>
                        <div style={{ fontWeight: "600", color: "#1e293b" }}>{leave.empname}</div>
                        <div style={{ color: "#64748b", fontSize: "11px" }}>{leave.designation}</div>
                      </td>
                      <td style={{ padding: "16px", whiteSpace: "nowrap", color: "#334155" }}>
                        <div><b>From:</b> {new Date(leave.from_date).toLocaleDateString("en-GB")}</div>
                        <div><b>To:</b> {new Date(leave.to_date).toLocaleDateString("en-GB")}</div>
                      </td>
                      <td style={{ padding: "16px", fontWeight: "700", color: "#4f46e5" }}>
                        {leave.days} Days
                      </td>
                      <td style={{ padding: "16px", maxWidth: "220px" }}>
                        <div style={{ fontStyle: "italic", color: "#334155", marginBottom: "4px" }}>"{leave.reason}"</div>
                        <div style={{ fontSize: "11px", color: "#64748b" }}>📍 {leave.region || "-"} | 🏢 {leave.project || "-"}</div>
                      </td>
                      <td style={{ padding: "16px", whiteSpace: "nowrap" }}>
                        <div style={{ fontSize: "12px", color: "#1e3a8a", fontWeight: "600" }}>🏷️ Stage: {leave.tagged_stage || "-"}</div>
                        <div style={{ fontSize: "11px", color: "#475569" }}>By: {leave.tagged_by_name || "System"}</div>
                      </td>
                      <td style={{ padding: "16px" }}>
                        <span style={{ 
                          display: "inline-block", padding: "4px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: "700",
                          background: leave.final_status === "Approved" ? "#dcfce7" : leave.final_status === "Rejected" || leave.final_status === "Cancelled" ? "#fee2e2" : "#fef9c3",
                          color: leave.final_status === "Approved" ? "#15803d" : leave.final_status === "Rejected" || leave.final_status === "Cancelled" ? "#b91c1c" : "#a16207"
                        }}>
                          {leave.final_status?.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: "16px", textAlign: "center" }}>
                        {Number(settings.tagged_cancel_enabled) === 1 && leave.final_status === "Approved" ? (
                          <button
                            onClick={() => setSelectedLeave(leave)}
                            style={{ background: "#fee2e2", color: "#ef4444", border: "1px solid #fca5a5", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}
                          >
                            Cancel
                          </button>
                        ) : (
                          <span style={{ color: "#94a3b8", fontSize: "11px" }}>N/A</span>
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
              🎴 STANDARD MODERN CARD CAROUSEL LAYOUT
             ================================================== */
          <div className="gm-cards-grid">
            {leaves.map((leave) => (
              <div key={leave.id} className="gm-modern-card">
                <div className="gm-card-top">
                  <div className="gm-user-info">
                    <div className="gm-avatar-glow">
                      {leave.empname?.[0]}
                    </div>

                    <div>
                      <h4>{leave.empname}</h4>
                      <span className="gm-dept-tag">
                        {leave.designation}
                      </span>
                    </div>
                  </div>

                  <div className="gm-duration-pill">
                    {leave.days} Days
                  </div>
                </div>

                {/* 👤 TAGGED BY BLUE ALERT INFO BLOCK */}
                <div 
                  style={{ 
                    background: "#eff6ff", 
                    borderLeft: "4px solid #2563eb", 
                    padding: "8px 12px", 
                    borderRadius: "0 6px 6px 0",
                    marginBottom: "15px",
                    fontSize: "13px",
                    color: "#1e3a8a"
                  }}
                >
                  📌 Tagged By Stage: <b style={{ textTransform: "capitalize" }}>{leave.tagged_stage || "Dynamic Step"}</b> 
                  <br />
                  Action handled by: <b>{leave.tagged_by_name || "System Authorization"}</b>
                </div>

                <div className="gm-date-range">
                  <div className="date-block">
                    <label>From</label>
                    <span>
                      {new Date(leave.from_date).toLocaleDateString("en-GB")}
                    </span>
                  </div>

                  <div className="date-separator">→</div>

                  <div className="date-block">
                    <label>To</label>
                    <span>
                      {new Date(leave.to_date).toLocaleDateString("en-GB")}
                    </span>
                  </div>
                </div>

                <div className="gm-reason-box">
                  <h3>Reason</h3>
                  <p>{leave.reason}</p>
                </div>

                {/* Grid details section */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2,1fr)",
                    gap: "10px",
                    marginTop: "15px",
                  }}
                >
                  <div className="gm-reason-box">
                    <h3>📍 Location</h3>
                    <p>{leave.region}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>🏢 Project</h3>
                    <p>{leave.project}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>CL Availed</h3>
                    <p>{leave.cl}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Balance Leave</h3>
                    <p>{leave.balance_leave}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>LOP</h3>
                    <p>{leave.lop}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Status</h3>
                    <p>{leave.final_status}</p>
                  </div>
                </div>

                {/* Step 2: Approval Status Box */}
                <div className="gm-reason-box" style={{ marginTop: "10px" }}>
                  <h3>Approval Status</h3>

                  {(() => {
                    const approvedLog = leave.approval_logs?.find(
                      (l) => l.status === "Approved"
                    );
                    const rejectedLog = leave.approval_logs?.find(
                      (l) => l.status === "Rejected"
                    );

                    if (rejectedLog) {
                      return (
                        <p>
                          ❌ Rejected by <b>{rejectedLog.name}</b>
                        </p>
                      );
                    }

                    if (approvedLog) {
                      return (
                        <p>
                          ✅ Approved by <b>{approvedLog.name}</b>
                        </p>
                      );
                    }

                    return <p>Pending</p>;
                  })()}
                </div>

                {/* Step 3: UI Block for Cancelled Leaves */}
                {leave.final_status === "Cancelled" && (
                  <div
                    className="gm-reason-box"
                    style={{
                      marginTop: "15px",
                      border: "1px solid #ff4d4f",
                      background: "#fff2f0",
                    }}
                  >
                    <h3>❌ Leave Cancelled</h3>
                    <p style={{ margin: "5px 0" }}>
                      <strong>Cancelled By:</strong>{" "}
                      {leave.cancelled_by_name || "Unknown"}
                    </p>
                    <p style={{ margin: "5px 0" }}>
                      <strong>Reason:</strong>{" "}
                      {leave.cancel_remarks || "-"}
                    </p>
                    <p style={{ margin: "5px 0" }}>
                      <strong>Cancelled On:</strong>{" "}
                      {leave.cancelled_on
                        ? new Date(leave.cancelled_on).toLocaleString("en-GB", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true
                          })
                        : "-"}
                    </p>
                  </div>
                )}

                {Number(settings.tagged_cancel_enabled) === 1 &&
                  leave.final_status === "Approved" && (
                    <div style={{ marginTop: "20px" }}>
                      <button
                        className="btn-gm-reject"
                        onClick={() => setSelectedLeave(leave)}
                      >
                        Cancel Leave
                      </button>
                    </div>
                  )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ==================================================
          📦 OVERLAY MODAL FOR CANCEL REMARKS INTAKE
         ================================================== */}
      {selectedLeave && (
        <div className="modal-overlay" onClick={() => setSelectedLeave(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2>Cancel Leave</h2>
            <p>Employee: <b>{selectedLeave.empname}</b></p>

            <textarea
              placeholder="Enter cancellation remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              style={{
                width: "100%",
                minHeight: "120px",
                marginTop: "15px",
                padding: "10px",
              }}
            />

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
              <button onClick={() => setSelectedLeave(null)}>Close</button>
              <button className="btn-gm-reject" onClick={handleCancel}>Confirm Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}