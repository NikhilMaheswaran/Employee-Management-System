import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function HOD() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const [leaves, setLeaves] = useState([]);
  const [hodComments, setHodComments] = useState({});
  const [loading, setLoading] = useState(true);
  const [processedIds, setProcessedIds] = useState(new Set()); // Tracks actions locally
  const [employees, setEmployees] = useState([]);

  // 🎛️ Layout View Switcher Engine ("card" or "table")
  const [viewMode, setViewMode] = useState("card");

  // 👥 UI Hooks Updates
  const [taggedUsers, setTaggedUsers] = useState({}); // Object map indexed by leave.id
  const [settings, setSettings] = useState({
    min_tag_users: 1,
    max_tag_users: 10,
  }); // Dynamic tagging bounds

  /* ================= FETCH DATA ================= */
  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leave-custom/pending");

      // 🔍 Console profiling verification block matching Manager capability
      res.data.forEach((leave) => {
        console.log(
          "Leave ID:",
          leave.id,
          "Tagged Users Array:",
          leave.tagged_users,
        );
      });

      setLeaves(res.data);
    } catch (err) {
      console.error("Error fetching HOD custom leaves:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await api.get("/admin/employees");
      setEmployees(res.data);
    } catch (err) {
      console.error("Error fetching employee directory:", err);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await api.get("/settings/tagging");
      setSettings(res.data);
    } catch (err) {
      console.error(
        "Failed to load tag boundaries settings, falling back to default.",
        err,
      );
    }
  };

  useEffect(() => {
    if (user?.empid) {
      fetchLeaves();
      fetchEmployees();
      fetchSettings();
    }
  }, []);

  const handleCommentChange = (id, value) => {
    setHodComments((prev) => ({ ...prev, [id]: value }));
  };

  /* ================= PROCESS ACTION ================= */
  const processAction = async (id, type) => {
    const comment = hodComments[id]?.trim();
    if (!comment) {
      alert(`⚠️ Please provide a HOD Remark before ${type.toLowerCase()}ing.`);
      return;
    }

    // 🛡️ Mandatory Dynamic Tagging Validation Checks (Only on Approval flows)
    if (type === "APPROVE") {
      const tags = taggedUsers[id] || [];
      const effectiveMinTags = Math.max(1, settings.min_tag_users || 1);

      if (
        tags.length < effectiveMinTags ||
        tags.length > settings.max_tag_users
      ) {
        return alert(
          `⚠️ You must tag at least ${effectiveMinTags} employee(s) (Maximum: ${settings.max_tag_users}).`,
        );
      }
    }

    try {
      const action = type === "APPROVE" ? "approve" : "reject";
      const endpoint = `/leave-custom/${action}/${id}`;

      // 📤 Payload updated to match unified structure with backend
      const res = await api.put(endpoint, {
        comment,
        taggedUsers: taggedUsers[id] || [],
      });

      alert(res.data.message);

      // ✅ PERSISTENCE LOGIC: Mark locally so it doesn't revert on this session
      setProcessedIds((prev) => new Set(prev).add(id));
      setLeaves((prev) =>
        prev.map((l) => (l.id === id ? { ...l, localStatus: type } : l)),
      );
    } catch (err) {
      console.error("Action Error:", err);
      alert(err.response?.data?.message || `Action failed. Please try again.`);
    }
  };

  const formatDate = (d) => {
    if (!d) return "-";
    return new Date(d).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Dynamic Border Accent Resolver for modern tagged panels
  const getStageColor = (stage) => {
    switch (stage?.toUpperCase()) {
      case "MANAGER":
        return { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" };
      case "HOD":
        return { bg: "#fef2f2", text: "#b91c1c", border: "#fca5a5" };
      case "HR":
        return { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0" };
      case "GM":
        return { bg: "#fdf4ff", text: "#a21caf", border: "#f5d0fe" };
      default:
        return { bg: "#f8fafc", text: "#475569", border: "#e2e8f0" };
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
            <h1>HOD Approval</h1>
            <p>Dynamic Workflow Authorization & Verification</p>
          </div>

          {/* 🎛️ MODERN LAYOUT SWITCH PANEL */}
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

          <div className="gm-status-badge">
            <span className="pulse-dot"></span>
            <strong>{leaves.length}</strong> Verification(s) Pending
          </div>
        </header>

        {loading ? (
          <div className="gm-loader-wrapper">
            <div className="gm-spinner"></div>
          </div>
        ) : leaves.length === 0 ? (
          <div className="gm-empty-state">
            <div className="empty-illustration">✅</div>
            <h3>Queue Fully Processed</h3>
          </div>
        ) : viewMode === "table" ? (
          /* ==================================================
              📊 EXCEL / GRID ROW SUMMARY SYSTEM 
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
                  <th style={{ padding: "12px 16px" }}>Employee</th>
                  <th style={{ padding: "12px 16px" }}>Duration</th>
                  <th style={{ padding: "12px 16px" }}>Dates</th>
                  <th style={{ padding: "12px 16px" }}>Reason / Project</th>
                  <th style={{ padding: "12px 16px" }}>Hierarchy Log State</th>
                  <th style={{ padding: "12px 16px" }}>Action Inputs</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave) => {
                  const flow =
                    typeof leave.approval_flow === "string"
                      ? JSON.parse(leave.approval_flow || "[]")
                      : leave.approval_flow || [];
                  const logs =
                    typeof leave.approval_logs === "string"
                      ? JSON.parse(leave.approval_logs || "[]")
                      : leave.approval_logs || [];
                  const hasAlreadyActed =
                    logs.some(
                      (log) => String(log.user) === String(user.empid),
                    ) || processedIds.has(leave.id);
                  const finalStatus =
                    logs.find((log) => String(log.user) === String(user.empid))
                      ?.status || leave.localStatus;

                  return (
                    <tr
                      key={leave.id}
                      style={{
                        borderBottom: "1px solid #f1f5f9",
                        background: hasAlreadyActed ? "#f8fafc" : "#ffffff",
                        verticalAlign: "top",
                      }}
                    >
                      <td style={{ padding: "16px" }}>
                        <div style={{ fontWeight: "600", color: "#1e293b" }}>
                          {leave.empname}
                        </div>
                        <div style={{ color: "#64748b", fontSize: "12px" }}>
                          #{leave.empid}
                        </div>
                        <div style={{ color: "#94a3b8", fontSize: "11px" }}>
                          {leave.designation}
                        </div>
                      </td>
                      <td
                        style={{
                          padding: "16px",
                          fontWeight: "700",
                          color: "#6366f1",
                        }}
                      >
                        {leave.days} Days
                      </td>
                      <td
                        style={{
                          padding: "16px",
                          color: "#334155",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <div>
                          <b>F:</b>{" "}
                          {new Date(leave.from_date).toLocaleDateString(
                            "en-GB",
                          )}
                        </div>
                        <div>
                          <b>T:</b>{" "}
                          {new Date(leave.to_date).toLocaleDateString("en-GB")}
                        </div>
                      </td>
                      <td style={{ padding: "16px", maxWidth: "240px" }}>
                        <div
                          style={{
                            color: "#334155",
                            fontStyle: "italic",
                            marginBottom: "4px",
                          }}
                        >
                          "{leave.reason}"
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748b" }}>
                          📍 {leave.region || "-"} | 🏢 {leave.project || "-"}
                        </div>
                      </td>
                      <td style={{ padding: "16px", minWidth: "200px" }}>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                          }}
                        >
                          {flow.map((f, i) => {
                            const isDone = logs.some(
                              (l) =>
                                l.role === f.role &&
                                String(l.user) === String(f.user),
                            );
                            return (
                              <div
                                key={i}
                                style={{
                                  fontSize: "11px",
                                  color: isDone
                                    ? "#16a34a"
                                    : leave.current_stage === f.role
                                      ? "#4f46e5"
                                      : "#94a3b8",
                                  fontWeight:
                                    leave.current_stage === f.role
                                      ? "600"
                                      : "400",
                                }}
                              >
                                {isDone
                                  ? "✅"
                                  : leave.current_stage === f.role
                                    ? "⏳"
                                    : "⚪"}{" "}
                                {f.role}: {f.name}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td style={{ padding: "16px" }}>
                        {hasAlreadyActed ? (
                          <span
                            style={{
                              display: "inline-block",
                              padding: "4px 8px",
                              borderRadius: "4px",
                              fontSize: "11px",
                              fontWeight: "700",
                              background:
                                finalStatus === "Approved" ||
                                finalStatus === "APPROVE"
                                  ? "#dcfce7"
                                  : "#fee2e2",
                              color:
                                finalStatus === "Approved" ||
                                finalStatus === "APPROVE"
                                  ? "#16a34a"
                                  : "#ef4444",
                            }}
                          >
                            {finalStatus === "Approved" ||
                            finalStatus === "APPROVE"
                              ? "VERIFIED"
                              : "REJECTED"}
                          </span>
                        ) : (
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                              width: "220px",
                            }}
                          >
                            <textarea
                              style={{
                                width: "100%",
                                padding: "6px",
                                borderRadius: "4px",
                                border: "1px solid #cbd5e1",
                                fontSize: "12px",
                                resize: "none",
                              }}
                              placeholder="HOD remarks..."
                              rows={1}
                              value={hodComments[leave.id] || ""}
                              onChange={(e) =>
                                handleCommentChange(leave.id, e.target.value)
                              }
                            />
                            <div style={{ display: "flex", gap: "6px" }}>
                              <button
                                onClick={() =>
                                  processAction(leave.id, "REJECT")
                                }
                                style={{
                                  flex: 1,
                                  background: "#ef4444",
                                  color: "white",
                                  border: "none",
                                  padding: "4px",
                                  borderRadius: "4px",
                                  fontSize: "12px",
                                  fontWeight: "600",
                                  cursor: "pointer",
                                }}
                              >
                                Reject
                              </button>
                              <button
                                onClick={() =>
                                  processAction(leave.id, "APPROVE")
                                }
                                style={{
                                  flex: 1,
                                  background: "#10b981",
                                  color: "white",
                                  border: "none",
                                  padding: "4px",
                                  borderRadius: "4px",
                                  fontSize: "12px",
                                  fontWeight: "600",
                                  cursor: "pointer",
                                }}
                              >
                                Approve
                              </button>
                            </div>
                          </div>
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
              const flow =
                typeof leave.approval_flow === "string"
                  ? JSON.parse(leave.approval_flow || "[]")
                  : leave.approval_flow || [];
              const logs =
                typeof leave.approval_logs === "string"
                  ? JSON.parse(leave.approval_logs || "[]")
                  : leave.approval_logs || [];
              const hasAlreadyActed =
                logs.some((log) => String(log.user) === String(user.empid)) ||
                processedIds.has(leave.id);
              const finalStatus =
                logs.find((log) => String(log.user) === String(user.empid))
                  ?.status || leave.localStatus;

              return (
                <div
                  key={leave.id}
                  className={`gm-modern-card ${hasAlreadyActed ? "processed-card" : ""}`}
                >
                  <div className="gm-card-top">
                    <div className="gm-user-info">
                      <div className="gm-avatar-glow">
                        {leave.empname?.charAt(0)}
                      </div>
                      <div>
                        <h4>{leave.empname}</h4>
                        <span className="gm-dept-tag">
                          ID: #{leave.empid} •{" "}
                          {leave.designation || "Staff Member"}
                        </span>
                      </div>
                    </div>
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
                    <div className="gm-duration-pill">{leave.days} Days</div>
                  </div>

                  <div className="gm-date-range">
                    <div className="date-block">
                      <label>From</label>
                      <span>
                        {new Date(leave.from_date).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <div className="date-separator">→</div>
                    <div className="date-block">
                      <label>To</label>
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
                    <h3>Employee's Reason</h3>
                    <p>{leave.reason}</p>
                  </div>

                  {/* ✅ HORIZONTAL ALIGNMENT FOR LOCATION AND PROJECT */}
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

                  {/* ✅ VERTICAL HIERARCHY TIMELINE */}
                  <div
                    className="history-timeline-container"
                    style={{ marginTop: "20px" }}
                  >
                    <label className="timeline-title">
                      Approval Hierarchy & Progress
                    </label>
                    <div className="history-stepper-vertical">
                      {flow.map((stage, idx) => {
                        const log = logs.find(
                          (l) =>
                            l.role === stage.role &&
                            String(l.user) === String(stage.user),
                        );
                        const isCurrent =
                          leave.current_stage === stage.role &&
                          !hasAlreadyActed;

                        let status = "pending";
                        if (log) {
                          status =
                            log.status.toLowerCase() === "approved" ||
                            log.status === "APPROVE"
                              ? "approved"
                              : "rejected";
                        } else if (isCurrent) {
                          status = "current";
                        }

                        return (
                          <div key={idx} className={`stepper-row ${status}`}>
                            <div className="stepper-left">
                              <div className="stepper-dot">
                                {status === "approved" && "✓"}
                                {status === "rejected" && "✕"}
                                {status === "current" && "⏳"}
                                {status === "pending" && idx + 1}
                              </div>
                              {idx !== flow.length - 1 && (
                                <div className="stepper-line"></div>
                              )}
                            </div>
                            <div className="stepper-right">
                              <div className="stepper-head">
                                <strong>{stage.role}</strong>
                                <span className="approver-name">
                                  👤 {stage.name || "Assigned"}
                                </span>
                              </div>
                              {log && (
                                <div className="stepper-comment">
                                  "{log.comment}"
                                  <div className="stepper-time">
                                    {formatDate(log.time)}
                                  </div>
                                </div>
                              )}
                              {isCurrent && (
                                <div
                                  className="stepper-time"
                                  style={{ color: "#6366f1" }}
                                >
                                  Pending your review...
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {
                    /* ==================================================
                      👥 MODERN SEGMENTED HISTORY OBSERVER DISPLAY
                     ================================================== */
                    leave.tagged_users?.length > 0 &&
                      (() => {
                        const groupedTags = leave.tagged_users.reduce(
                          (acc, tag) => {
                            const stage = tag.tagged_stage || "Unknown";
                            if (!acc[stage]) acc[stage] = [];
                            acc[stage].push(tag);
                            return acc;
                          },
                          {},
                        );

                        return (
                          <div
                            style={{
                              marginTop: "20px",
                              padding: "16px",
                              background: "#f8fafc",
                              borderRadius: "10px",
                              border: "1px solid #e2e8f0",
                            }}
                          >
                            <h3
                              style={{
                                fontSize: "14px",
                                fontWeight: "700",
                                color: "#334155",
                                margin: "0 0 12px 0",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                              }}
                            >
                              👥 Workflow Observers
                            </h3>

                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: "12px",
                              }}
                            >
                              {Object.entries(groupedTags).map(
                                ([stage, tags]) => {
                                  const colors = getStageColor(stage);
                                  return (
                                    <div
                                      key={stage}
                                      style={{
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "6px",
                                        background: "#ffffff",
                                        padding: "10px",
                                        borderRadius: "8px",
                                        border: `1px solid ${colors.border}`,
                                      }}
                                    >
                                      <div
                                        style={{
                                          display: "flex",
                                          justifyContent: "space-between",
                                          alignItems: "center",
                                        }}
                                      >
                                        <span
                                          style={{
                                            fontSize: "11px",
                                            fontWeight: "700",
                                            textTransform: "uppercase",
                                            background: colors.bg,
                                            color: colors.text,
                                            padding: "2px 8px",
                                            borderRadius: "4px",
                                            border: `1px solid ${colors.border}`,
                                          }}
                                        >
                                          {stage} Phase
                                        </span>
                                        <span
                                          style={{
                                            fontSize: "11px",
                                            color: "#64748b",
                                          }}
                                        >
                                          By: <b>{tags[0]?.tagged_by_name}</b>
                                        </span>
                                      </div>
                                      <div
                                        style={{
                                          display: "flex",
                                          flexWrap: "wrap",
                                          gap: "6px",
                                          marginTop: "4px",
                                        }}
                                      >
                                        {tags.map((tag) => (
                                          <div
                                            key={`${stage}-${tag.empid}`}
                                            style={{
                                              display: "inline-flex",
                                              alignItems: "center",
                                              padding: "4px 10px",
                                              background: "#f1f5f9",
                                              borderRadius: "6px",
                                              border: "1px solid #e2e8f0",
                                              fontSize: "12px",
                                              color: "#334155",
                                            }}
                                          >
                                            <strong>{tag.name}</strong>
                                            <span
                                              style={{
                                                color: "#64748b",
                                                marginLeft: "4px",
                                                fontSize: "11px",
                                              }}
                                            >
                                              (#{tag.empid})
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                },
                              )}
                            </div>
                          </div>
                        );
                      })()
                  }

                  <div className="gm-input-section">
                    {hasAlreadyActed ? (
                      <div
                        className={`status-notice-badge ${finalStatus === "Approved" || finalStatus === "APPROVE" ? "bg-success" : "bg-danger"}`}
                      >
                        {finalStatus === "Approved" || finalStatus === "APPROVE"
                          ? "✅ VERIFIED & APPROVED"
                          : "❌ REQUEST REJECTED"}
                      </div>
                    ) : (
                      <>
                        <div
                          className="gm-action-btns"
                          style={{ display: "flex", flexDirection: "column" }}
                        >
                          {/* 👥 TAG EMPLOYEES FIELD PLACED FIRST (SWAPPED UP) */}
                          <div
                            style={{
                              marginBottom: "15px",
                              width: "100%",
                              textAlign: "left",
                              position: "relative",
                            }}
                          >
                            <label
                              style={{
                                display: "block",
                                marginBottom: "8px",
                                fontWeight: "600",
                                color: "#1e293b",
                                fontSize: "14px",
                              }}
                            >
                              👥 Tag Employees (Observers for current stage)
                            </label>

                            <div className="gm-multiselect-combobox1">
                              <div className="gm-multiselect-chips-zone1">
                                {(taggedUsers[leave.id] || []).map((empId) => {
                                  const matchingEmp = employees.find(
                                    (e) => String(e.empid) === String(empId),
                                  );
                                  return (
                                    <span
                                      key={empId}
                                      className="gm-multiselect-chip1"
                                    >
                                      {matchingEmp
                                        ? matchingEmp.empname
                                        : empId}
                                      <button
                                        type="button"
                                        className="gm-remove-chip-btn1"
                                        onClick={() => {
                                          setTaggedUsers((prev) => ({
                                            ...prev,
                                            [leave.id]: (
                                              prev[leave.id] || []
                                            ).filter((id) => id !== empId),
                                          }));
                                        }}
                                      >
                                        ✕
                                      </button>
                                    </span>
                                  );
                                })}

                                <input
                                  type="text"
                                  className="gm-multiselect-input1"
                                  placeholder={
                                    (taggedUsers[leave.id] || []).length === 0
                                      ? "🔍 Search name or ID to tag..."
                                      : ""
                                  }
                                  value={
                                    hodComments[`search_${leave.id}`] || ""
                                  }
                                  onChange={(e) =>
                                    handleCommentChange(
                                      `search_${leave.id}`,
                                      e.target.value,
                                    )
                                  }
                                  onFocus={() =>
                                    handleCommentChange(
                                      `dropdown_open_${leave.id}`,
                                      "true",
                                    )
                                  }
                                />
                              </div>

                              {hodComments[`dropdown_open_${leave.id}`] ===
                                "true" && (
                                <div className="gm-multiselect-dropdown1">
                                  {employees
                                    .filter((emp) => {
                                      const query = (
                                        hodComments[`search_${leave.id}`] || ""
                                      ).toLowerCase();
                                      return (
                                        (emp.empname || "")
                                          .toLowerCase()
                                          .includes(query) ||
                                        String(emp.empid)
                                          .toLowerCase()
                                          .includes(query)
                                      );
                                    })
                                    .slice(0, 8)
                                    .map((emp) => {
                                      const isCurrentlySelected = (
                                        taggedUsers[leave.id] || []
                                      ).includes(emp.empid);
                                      return (
                                        <div
                                          key={emp.empid}
                                          className={`gm-multiselect-row1 ${isCurrentlySelected ? "selected" : ""}`}
                                          onClick={() => {
                                            setTaggedUsers((prev) => {
                                              const currentTags =
                                                prev[leave.id] || [];
                                              const updatedTags =
                                                currentTags.includes(emp.empid)
                                                  ? currentTags.filter(
                                                      (id) => id !== emp.empid,
                                                    )
                                                  : [...currentTags, emp.empid];
                                              return {
                                                ...prev,
                                                [leave.id]: updatedTags,
                                              };
                                            });
                                            handleCommentChange(
                                              `search_${leave.id}`,
                                              "",
                                            );
                                          }}
                                        >
                                          <div className="gm-row-checkbox1">
                                            {isCurrentlySelected && "✓"}
                                          </div>
                                          <div className="gm-row-text1">
                                            <strong>{emp.empname}</strong>
                                            <span>
                                              #{emp.empid} • {emp.role}
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })}

                                  {employees.filter((emp) => {
                                    const query = (
                                      hodComments[`search_${leave.id}`] || ""
                                    ).toLowerCase();
                                    return (
                                      (emp.empname || "")
                                        .toLowerCase()
                                        .includes(query) ||
                                      String(emp.empid)
                                        .toLowerCase()
                                        .includes(query)
                                    );
                                  }).length === 0 && (
                                    <div className="gm-multiselect-empty1">
                                      No matching employees found
                                    </div>
                                  )}

                                  <div
                                    className="gm-multiselect-close-tray1"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCommentChange(
                                        `dropdown_open_${leave.id}`,
                                        "false",
                                      );
                                    }}
                                  >
                                    Close Dropdown Panel ✕
                                  </div>
                                </div>
                              )}
                            </div>

                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                marginTop: "6px",
                              }}
                            >
                              <small
                                style={{ color: "#64748b", fontSize: "12px" }}
                              >
                                Click on names to add or remove tags without
                                using keys
                              </small>
                              <small
                                style={{
                                  color: "#6366f1",
                                  fontWeight: "500",
                                  fontSize: "12px",
                                }}
                              >
                                Required tags:{" "}
                                {Math.max(1, settings.min_tag_users)} -{" "}
                                {settings.max_tag_users}
                              </small>
                            </div>
                          </div>

                          {/* 📝 REMARKS TEXTAREA PLACED SECOND (SWAPPED DOWN) */}
                          <textarea
                            className="gm-textarea"
                            placeholder="Enter HOD remarks and approval notes..."
                            value={hodComments[leave.id] || ""}
                            onChange={(e) =>
                              handleCommentChange(leave.id, e.target.value)
                            }
                          />

                          <div
                            style={{
                              display: "flex",
                              gap: "10px",
                              width: "100%",
                              marginTop: "15px",
                            }}
                          >
                            <button
                              className="btn-gm-reject"
                              style={{ flex: 1 }}
                              onClick={() => processAction(leave.id, "REJECT")}
                            >
                              Reject
                            </button>
                            <button
                              className="btn-gm-approve"
                              style={{ flex: 2 }}
                              onClick={() => processAction(leave.id, "APPROVE")}
                            >
                              Verify & Approve
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
