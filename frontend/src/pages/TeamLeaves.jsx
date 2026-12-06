import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function TeamLeaves() {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isExcelView, setIsExcelView] = useState(false); // 📊 Manages grid vs spreadsheet layout states

  useEffect(() => {
    fetchTeamLeaves();
  }, []);

  const fetchTeamLeaves = async () => {
    try {
      const res = await api.get("/leave-custom/team-leaves");
      setLeaves(res.data);
    } catch (err) {
      console.error("Failed to fetch team leaves", err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "On Leave":
        return "approved";
      case "Upcoming":
        return "pending";
      default:
        return "rejected";
    }
  };

  return (
    <div className="gm-dashboard-root">
      <Navbar />

      <div className="gm-main-container">
        <header className="gm-glass-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
          <div>
            <h1>Team Leaves</h1>
            <p>
              Employees assigned under your approval hierarchy and their leave status.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
            {/* 🎛️ Modern Layout Toggle Controls */}
            <div style={{ display: "flex", alignItems: "center", background: "#f1f5f9", padding: "4px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <button
                type="button"
                onClick={() => setIsExcelView(false)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: "600",
                  cursor: "pointer",
                  border: "none",
                  background: !isExcelView ? "#ffffff" : "transparent",
                  color: !isExcelView ? "#0f172a" : "#64748b",
                  boxShadow: !isExcelView ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                  transition: "all 0.2s ease"
                }}
              >
                📱 Cards
              </button>
              <button
                type="button"
                onClick={() => setIsExcelView(true)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: "600",
                  cursor: "pointer",
                  border: "none",
                  background: isExcelView ? "#ffffff" : "transparent",
                  color: isExcelView ? "#0f172a" : "#64748b",
                  boxShadow: isExcelView ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                  transition: "all 0.2s ease"
                }}
              >
                📊 Excel View
              </button>
            </div>

            <div className="gm-status-badge">
              {leaves.length} Records
            </div>
          </div>
        </header>

        {loading ? (
          <div className="gm-loader-wrapper">
            <div className="gm-spinner"></div>
          </div>
        ) : leaves.length === 0 ? (
          <div className="gm-empty-state">
            <h3>No leave records found</h3>
          </div>
        ) : isExcelView ? (
          /* ================= 📊 HIGH-DENSITY EXCEL VIEW ================= */
          <div 
            style={{ 
              width: "100%", 
              background: "#ffffff", 
              borderRadius: "12px", 
              border: "1px solid #e2e8f0", 
              boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)", 
              overflowX: "auto" 
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px", fontFamily: "sans-serif" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>Emp ID</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>Employee Name</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>Designation</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>Department</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>From Date</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>To Date</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600", textAlign: "center" }}>Days</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>Location</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>Project</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600" }}>Reason for leave</th>
                  <th style={{ padding: "14px 16px", fontWeight: "600", textAlign: "center" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave, idx) => (
                  <tr 
                    key={leave.id} 
                    style={{ 
                      borderBottom: "1px solid #e2e8f0",
                      background: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                      hover: { background: "#f1f5f9" }
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#f1f5f9"}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? "#ffffff" : "#f8fafc"}
                  >
                    <td style={{ padding: "12px 16px", fontWeight: "600", color: "#64748b" }}>#{leave.empid}</td>
                    <td style={{ padding: "12px 16px", fontWeight: "600", color: "#0f172a" }}>{leave.empname}</td>
                    <td style={{ padding: "12px 16px", color: "#334155" }}>{leave.designation || "-"}</td>
                    <td style={{ padding: "12px 16px", color: "#334155" }}>{leave.department || "-"}</td>
                    <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>{new Date(leave.from_date).toLocaleDateString("en-GB")}</td>
                    <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>{new Date(leave.to_date).toLocaleDateString("en-GB")}</td>
                    <td style={{ padding: "12px 16px", textAlign: "center", fontWeight: "600" }}>{leave.days}</td>
                    <td style={{ padding: "12px 16px", color: "#475569" }}>{leave.region || "-"}</td>
                    <td style={{ padding: "12px 16px", color: "#475569" }}>{leave.project || "-"}</td>
                    <td style={{ padding: "12px 16px", maxWidth: "220px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#64748b" }} title={leave.reason}>
                      {leave.reason}
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "center" }}>
                      <span 
                        style={{
                          display: "inline-block",
                          padding: "4px 10px",
                          borderRadius: "9999px",
                          fontSize: "12px",
                          fontWeight: "600",
                          textTransform: "uppercase",
                          background: leave.leave_status === "On Leave" ? "#dcfce7" : leave.leave_status === "Upcoming" ? "#fef3c7" : "#f1f5f9",
                          color: leave.leave_status === "On Leave" ? "#166534" : leave.leave_status === "Upcoming" ? "#92400e" : "#475569"
                        }}
                      >
                        {leave.leave_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* ================= 📱 STANDARD CARD VIEW ================= */
          <div className="gm-cards-grid">
            {leaves.map((leave) => (
              <div
                key={leave.id}
                className="gm-modern-card"
              >
                <div className="gm-card-top">
                  <div className="gm-user-info">
                    <div className="gm-avatar-glow">
                      {leave.empname?.[0]}
                    </div>

                    <div>
                      <h4>{leave.empname}</h4>
                      <span className="gm-dept-tag">
                        #{leave.empid}
                      </span>
                    </div>
                  </div>

                  <div className={`status-pill ${getStatusClass(leave.leave_status)}`}>
                    {leave.leave_status}
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2,1fr)",
                    gap: "10px",
                    marginTop: "15px",
                  }}
                >
                  <div className="gm-reason-box">
                    <h3>Designation</h3>
                    <p>{leave.designation || "-"}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Department</h3>
                    <p>{leave.department || "-"}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Leave Start</h3>
                    <p>{new Date(leave.from_date).toLocaleDateString("en-GB")}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Leave End</h3>
                    <p>{new Date(leave.to_date).toLocaleDateString("en-GB")}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Total Days</h3>
                    <p>{leave.days}</p>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Final Status</h3>
                    <p>{leave.final_status}</p>
                  </div>
                </div>

                <div
                  className="gm-reason-box"
                  style={{ marginTop: "15px" }}
                >
                  <h3>Reason</h3>
                  <p>{leave.reason}</p>
                </div>

                <div
                  style={{
                    marginTop: "15px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span
                    style={{
                      fontWeight: "600",
                      color:
                        leave.leave_status === "On Leave"
                          ? "#16a34a"
                          : leave.leave_status === "Upcoming"
                          ? "#d97706"
                          : "#64748b",
                    }}
                  >
                    {leave.leave_status}
                  </span>

                  <span style={{ fontSize: "13px", color: "#64748b" }}>
                    {leave.region || "-"} | {leave.project || "-"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}