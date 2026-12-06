import { useEffect, useState, useMemo } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

// 🌍 Global Key for a unified look across all modules
const STORAGE_KEY = "defaultView";

// Helper to generate consistent avatar colors matching the reference UI
const AVATAR_COLORS = [
  "#2e7d75",
  "#eab308",
  "#d97757",
  "#6366f1",
  "#0284c7",
  "#7c3aed",
  "#059669",
  "#e11d48",
];

const getAvatarColor = (empid) => {
  const str = String(empid || "");
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

export default function Manager() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const [leaves, setLeaves] = useState([]);
  const [comments, setComments] = useState({});
  const [loading, setLoading] = useState(true);
  const [processedIds, setProcessedIds] = useState(new Set());
  const [employees, setEmployees] = useState([]);

  // 🎛️ Layout View Switcher Engine (Loads unified choice or defaults to "card")
  const [viewMode, setViewMode] = useState(() => {
    return localStorage.getItem(STORAGE_KEY) || "card";
  });

  // 🔄 Dedicated state to drive instant UI toggle animations cleanly
  const [isDefaultView, setIsDefaultView] = useState(() => {
    return localStorage.getItem(STORAGE_KEY) === viewMode;
  });

  // 🔍 Filter: Show only unverified/pending requests
  const [filterPendingOnly, setFilterPendingOnly] = useState(false);

  // 👥 UI Hooks Updates
  const [taggedUsers, setTaggedUsers] = useState({});
  // Temporary selection buffer inside the dropdown before clicking "Add"
  const [draftTaggedUsers, setDraftTaggedUsers] = useState({});
  const [openDropdownId, setOpenDropdownId] = useState(null);
  const [tagSearchQueries, setTagSearchQueries] = useState({});

  const [settings, setSettings] = useState({
    min_tag_users: 1,
    max_tag_users: 10,
  });

  /* ================= VIEW CHANGING LOGIC ================= */
  const changeView = (mode) => {
    setViewMode(mode);

    if (localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, mode);
    }

    setIsDefaultView(localStorage.getItem(STORAGE_KEY) === mode);
  };

  const handleDefaultView = (checked) => {
    if (checked) {
      localStorage.setItem(STORAGE_KEY, viewMode);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }

    setIsDefaultView(checked);
  };

  /* ================= FETCH DATA ================= */
  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leave-custom/pending");
      setLeaves(res.data);
    } catch (err) {
      console.error("Error fetching custom pending leaves:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await api.get("/admin/employees");
      setEmployees(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await api.get("/settings/tagging");
      setSettings(res.data);
    } catch (err) {
      console.error(
        "Failed to load tag boundaries settings, falling back to default.",
        err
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
    setComments((prev) => ({ ...prev, [id]: value }));
  };

  /* ================= MULTI-SELECT DROPDOWN HANDLERS ================= */
  const openTagDropdown = (leaveId) => {
    setDraftTaggedUsers((prev) => ({
      ...prev,
      [leaveId]: [...(taggedUsers[leaveId] || [])],
    }));
    setOpenDropdownId(leaveId);
  };

  const toggleDraftEmployee = (leaveId, empid) => {
    setDraftTaggedUsers((prev) => {
      const current = prev[leaveId] || [];
      const exists = current.some((id) => String(id) === String(empid));
      const updated = exists
        ? current.filter((id) => String(id) !== String(empid))
        : [...current, empid];
      return { ...prev, [leaveId]: updated };
    });
  };

  const handleSelectAllFiltered = (leaveId, filteredEmps) => {
    const currentDraft = draftTaggedUsers[leaveId] || [];
    const filteredIds = filteredEmps.map((e) => e.empid);
    const allFilteredSelected =
      filteredIds.length > 0 &&
      filteredIds.every((id) =>
        currentDraft.some((draftId) => String(draftId) === String(id))
      );

    setDraftTaggedUsers((prev) => {
      if (allFilteredSelected) {
        // Deselect all currently visible filtered employees
        return {
          ...prev,
          [leaveId]: currentDraft.filter(
            (id) => !filteredIds.some((fId) => String(fId) === String(id))
          ),
        };
      } else {
        // Add all currently visible filtered employees without duplicates
        const merged = [...currentDraft];
        filteredIds.forEach((fId) => {
          if (!merged.some((id) => String(id) === String(fId))) {
            merged.push(fId);
          }
        });
        return { ...prev, [leaveId]: merged };
      }
    });
  };

  const confirmTagSelection = (leaveId) => {
    setTaggedUsers((prev) => ({
      ...prev,
      [leaveId]: draftTaggedUsers[leaveId] || [],
    }));
    setOpenDropdownId(null);
    setTagSearchQueries((prev) => ({ ...prev, [leaveId]: "" }));
  };

  const cancelTagSelection = (leaveId) => {
    setOpenDropdownId(null);
    setTagSearchQueries((prev) => ({ ...prev, [leaveId]: "" }));
  };

  /* Helper to check if a record is already acted upon by Manager */
  const isLeaveActed = (leave) => {
    const logs =
      typeof leave.approval_logs === "string"
        ? JSON.parse(leave.approval_logs || "[]")
        : leave.approval_logs || [];

    return (
      logs.some((log) => String(log.user) === String(user.empid)) ||
      processedIds.has(leave.id) ||
      Boolean(leave.localStatus)
    );
  };

  // 🎯 Filtered Leaves list based on the toggle switch
  const displayedLeaves = useMemo(() => {
    if (!filterPendingOnly) return leaves;
    return leaves.filter((leave) => !isLeaveActed(leave));
  }, [leaves, filterPendingOnly, processedIds, user.empid]);

  const pendingCount = useMemo(() => {
    return leaves.filter((leave) => !isLeaveActed(leave)).length;
  }, [leaves, processedIds, user.empid]);

/* ================= PROCESS ACTION ================= */
  const processAction = async (id, type) => {
    const comment = comments[id]?.trim();
    if (!comment) {
      alert(`⚠️ A comment is required before ${type.toLowerCase()}ing.`);
      return;
    }

    const activeTags =
      (taggedUsers[id]?.length > 0
        ? taggedUsers[id]
        : openDropdownId === id
        ? draftTaggedUsers[id]
        : []) || [];

    const targetLeave = leaves.find((l) => l.id === id);
    const normalizedStage = String(targetLeave?.current_stage || "")
      .trim()
      .toLowerCase();
    const isManagerStage = normalizedStage === "manager";

    if (isManagerStage) {
      if (activeTags.length < 2 || activeTags.length > 5) {
        return alert(
          `⚠️ Manager must select at least 2 and at most 5 people, including at least 1 Director.`
        );
      }

      const taggedEmployees = employees.filter((emp) =>
        activeTags.some(
          (tagId) => String(tagId).trim() === String(emp.empid).trim()
        )
      );
      const hasDirector = taggedEmployees.some(
        (emp) => String(emp.role || "").trim().toLowerCase() === "director"
      );

      if (!hasDirector) {
        return alert(
          `⚠️ At least 1 Director must be included among the tagged people.`
        );
      }
    } else if (activeTags.length > 5) {
      return alert(`⚠️ Maximum 5 people can be tagged.`);
    }

    try {
      const endpoint =
        type === "APPROVE"
          ? `/leave-custom/approve/${id}`
          : `/leave-custom/reject/${id}`;
      const res = await api.put(endpoint, {
        comment,
        taggedUsers: activeTags,
      });

      alert(res.data.message);
      setOpenDropdownId(null);
      setProcessedIds((prev) => new Set(prev).add(id));
      setLeaves((prev) =>
        prev.map((l) => (l.id === id ? { ...l, localStatus: type } : l))
      );
      fetchLeaves();
    } catch (err) {
      alert(err.response?.data?.message || `Action failed.`);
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
            <h1>Workflow Approval</h1>
            <p>Review and process requests within your custom hierarchy.</p>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            {/* 🎛️ MODERN LAYOUT SWITCH PANEL */}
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
                  onClick={() => changeView("card")}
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
                      viewMode === "card"
                        ? "0 1px 3px rgba(0,0,0,0.1)"
                        : "none",
                  }}
                >
                  🎴 Card View
                </button>
                <button
                  type="button"
                  onClick={() => changeView("table")}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: "600",
                    cursor: "pointer",
                    border: "none",
                    transition: "all 0.2s",
                    background:
                      viewMode === "table" ? "#ffffff" : "transparent",
                    color: viewMode === "table" ? "#0f172a" : "#64748b",
                    boxShadow:
                      viewMode === "table"
                        ? "0 1px 3px rgba(0,0,0,0.1)"
                        : "none",
                  }}
                >
                  📊 Grid Excel View
                </button>
                {/* ⏳ PENDING ONLY TOGGLE BUTTON */}
                <button
                  type="button"
                  onClick={() => setFilterPendingOnly((prev) => !prev)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "6px 14px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: "600",
                    cursor: "pointer",
                    border: filterPendingOnly
                      ? "1px solid #4f46e5"
                      : "1px solid #cbd5e1",
                    background: filterPendingOnly ? "#4f46e5" : "#ffffff",
                    color: filterPendingOnly ? "#ffffff" : "#475569",
                    boxShadow: filterPendingOnly
                      ? "0 2px 4px rgba(79, 70, 229, 0.2)"
                      : "0 1px 2px rgba(0,0,0,0.05)",
                    transition: "all 0.2s ease-in-out",
                  }}
                >
                  <span>{filterPendingOnly ? "✓" : "⏳"}</span>
                  <span>Show Only Pending Records</span>
                  <span
                    style={{
                      background: filterPendingOnly ? "#6366f1" : "#f1f5f9",
                      color: filterPendingOnly ? "#ffffff" : "#475569",
                      padding: "1px 7px",
                      borderRadius: "10px",
                      fontSize: "11px",
                      marginLeft: "2px",
                    }}
                  >
                    {pendingCount}
                  </span>
                </button>
              </div>

              {/* 💾 INSTANT REACTION SWITCH TOGGLE CONTAINER */}
              <div
                style={{
                  marginTop: "8px",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  userSelect: "none",
                }}
              >
                <label
                  htmlFor="defaultViewToggle"
                  style={{
                    fontSize: "12px",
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
                    width: "34px",
                    height: "18px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    id="defaultViewToggle"
                    checked={isDefaultView}
                    onChange={(e) => handleDefaultView(e.target.checked)}
                    style={{ opacity: 0, width: 0, height: 0 }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      backgroundColor: isDefaultView ? "#0f172a" : "#cbd5e1",
                      transition:
                        "background-color 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                      borderRadius: "34px",
                      boxShadow: isDefaultView
                        ? "inset 0 1px 2px rgba(0,0,0,0.15)"
                        : "none",
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      height: "14px",
                      width: "14px",
                      left: "2px",
                      bottom: "2px",
                      backgroundColor: "white",
                      transition:
                        "transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                      borderRadius: "50%",
                      transform: isDefaultView
                        ? "translateX(16px)"
                        : "translateX(0)",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="gm-status-badge">
            <span className="pulse-dot"></span>
            <strong>{pendingCount}</strong> Pending /{" "}
            <strong>{leaves.length}</strong> Total
          </div>
        </header>

        {loading ? (
          <div className="gm-loader-wrapper">
            <div className="gm-spinner"></div>
          </div>
        ) : displayedLeaves.length === 0 ? (
          <div className="gm-empty-state">
            <div className="empty-illustration">✨</div>
            <h3>
              {filterPendingOnly
                ? "All Pending Requests Have Been Processed!"
                : "All Caught Up!"}
            </h3>
            {filterPendingOnly && leaves.length > 0 && (
              <button
                onClick={() => setFilterPendingOnly(false)}
                style={{
                  marginTop: "12px",
                  padding: "6px 14px",
                  background: "#e2e8f0",
                  border: "none",
                  borderRadius: "6px",
                  fontSize: "12px",
                  fontWeight: "600",
                  color: "#334155",
                  cursor: "pointer",
                }}
              >
                Show All Records ({leaves.length})
              </button>
            )}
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
                {displayedLeaves.map((leave) => {
                  const flow =
                    typeof leave.approval_flow === "string"
                      ? JSON.parse(leave.approval_flow || "[]")
                      : leave.approval_flow || [];
                  const logs =
                    typeof leave.approval_logs === "string"
                      ? JSON.parse(leave.approval_logs || "[]")
                      : leave.approval_logs || [];
                  const hasAlreadyActed = isLeaveActed(leave);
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
                            "en-GB"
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
                                String(l.user) === String(f.user)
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
                              ? "APPROVED"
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
                              placeholder="Remarks..."
                              rows={1}
                              value={comments[leave.id] || ""}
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
            {displayedLeaves.map((leave) => {
              const flow =
                typeof leave.approval_flow === "string"
                  ? JSON.parse(leave.approval_flow || "[]")
                  : leave.approval_flow || [];
              const logs =
                typeof leave.approval_logs === "string"
                  ? JSON.parse(leave.approval_logs || "[]")
                  : leave.approval_logs || [];
              const hasAlreadyActed = isLeaveActed(leave);
              const finalStatus =
                logs.find((log) => String(log.user) === String(user.empid))
                  ?.status || leave.localStatus;

              const isManagerStage =
                  String(leave.current_stage || "").trim().toLowerCase() === "manager";
                  const tagRequirementLabel = isManagerStage
                  ? "Required tags: 2 - 5 (Min 1 Director)"
                  : "Optional tags: Up to 5";

              // Filtered employees for this card's dropdown
              const searchQuery = (
                tagSearchQueries[leave.id] || ""
              ).toLowerCase();
              const filteredEmployees = employees.filter(
                (emp) =>
                  (emp.empname || "").toLowerCase().includes(searchQuery) ||
                  String(emp.empid).toLowerCase().includes(searchQuery) ||
                  (emp.role || "").toLowerCase().includes(searchQuery)
              );

              const currentDraft = draftTaggedUsers[leave.id] || [];
              const isAllFilteredSelected =
                filteredEmployees.length > 0 &&
                filteredEmployees.every((emp) =>
                  currentDraft.some((id) => String(id) === String(emp.empid))
                );
              const isDropdownOpen = openDropdownId === leave.id;

              return (
                <div
                  key={leave.id}
                  className={`gm-modern-card ${
                    hasAlreadyActed ? "processed-card" : ""
                  }`}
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

                  <div
                    className="gm-info-row-inline"
                    style={{ display: "flex", gap: "15px", marginTop: "15px" }}
                  >
                    <div
                      className="gm-reason-box"
                      style={{ flex: 1, marginTop: 0 }}
                    >
                      <h3>CL Already Availed</h3>
                      <p>{leave.cl}</p>
                    </div>
                    <div
                      className="gm-reason-box"
                      style={{ flex: 1, marginTop: 0 }}
                    >
                      <h3>CL Balance</h3>
                      <p>{leave.balance_leave}</p>
                    </div>
                  </div>

                  {/* Vertical Hierarchy Timeline Block */}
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
                            String(l.user) === String(stage.user)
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

                  {/* Observers Display */}
                  {leave.tagged_users?.length > 0 &&
                    (() => {
                      const groupedTags = leave.tagged_users.reduce(
                        (acc, tag) => {
                          const stage = tag.tagged_stage || "Unknown";
                          if (!acc[stage]) acc[stage] = [];
                          acc[stage].push(tag);
                          return acc;
                        },
                        {}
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
                            {Object.entries(groupedTags).map(([stage, tags]) => {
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
                            })}
                          </div>
                        </div>
                      );
                    })()}

                  <div className="gm-input-section">
                    {hasAlreadyActed ? (
                      <div
                        className={`status-notice-badge ${
                          finalStatus === "Approved" ||
                          finalStatus === "APPROVE"
                            ? "bg-success"
                            : "bg-danger"
                        }`}
                      >
                        {finalStatus === "Approved" ||
                        finalStatus === "APPROVE"
                          ? "✅ REQUEST APPROVED"
                          : "❌ REQUEST REJECTED"}
                      </div>
                    ) : (
                      <div
                        className="gm-action-btns"
                        style={{ display: "flex", flexDirection: "column" }}
                      >
                        {/* ==========================================================
                            👥 MULTI-SELECT SEARCH DROPDOWN (MATCHING SCREENSHOT)
                           ========================================================== */}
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

                          {/* Selected Chips & Dropdown Trigger */}
                          <div
                            onClick={() => {
                              if (!isDropdownOpen) openTagDropdown(leave.id);
                            }}
                            style={{
                              minHeight: "42px",
                              padding: "6px 12px",
                              borderRadius: "8px",
                              border: isDropdownOpen
                                ? "1px solid #94a3b8"
                                : "1px solid #cbd5e1",
                              background: "#ffffff",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: "6px",
                              cursor: "pointer",
                              boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: "6px",
                                alignItems: "center",
                                flex: 1,
                              }}
                            >
                              {(taggedUsers[leave.id] || []).length === 0 ? (
                                <span
                                  style={{
                                    color: "#94a3b8",
                                    fontSize: "13px",
                                  }}
                                >
                                  Select employees to tag...
                                </span>
                              ) : (
                                (taggedUsers[leave.id] || []).map((empId) => {
                                  const matchingEmp = employees.find(
                                    (e) => String(e.empid) === String(empId)
                                  );
                                  return (
                                    <span
                                      key={empId}
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "6px",
                                        background: "#f1f5f9",
                                        color: "#1e293b",
                                        border: "1px solid #e2e8f0",
                                        padding: "3px 8px",
                                        borderRadius: "6px",
                                        fontSize: "12px",
                                        fontWeight: "600",
                                      }}
                                    >
                                      {matchingEmp
                                        ? matchingEmp.empname
                                        : empId}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setTaggedUsers((prev) => ({
                                            ...prev,
                                            [leave.id]: (
                                              prev[leave.id] || []
                                            ).filter(
                                              (id) =>
                                                String(id) !== String(empId)
                                            ),
                                          }));
                                          setDraftTaggedUsers((prev) => ({
                                            ...prev,
                                            [leave.id]: (
                                              prev[leave.id] || []
                                            ).filter(
                                              (id) =>
                                                String(id) !== String(empId)
                                            ),
                                          }));
                                        }}
                                        style={{
                                          background: "transparent",
                                          border: "none",
                                          color: "#64748b",
                                          cursor: "pointer",
                                          padding: "0 2px",
                                          fontSize: "12px",
                                          lineHeight: 1,
                                        }}
                                      >
                                        ✕
                                      </button>
                                    </span>
                                  );
                                })
                              )}
                            </div>
                            <span
                              style={{
                                color: "#64748b",
                                fontSize: "11px",
                                marginLeft: "8px",
                              }}
                            >
                              {isDropdownOpen ? "▲" : "▼"}
                            </span>
                          </div>

                          {/* Dropdown Panel matching reference screenshot */}
                          {isDropdownOpen && (
                            <div
                              style={{
                                marginTop: "6px",
                                background: "#ffffff",
                                borderRadius: "10px",
                                border: "1px solid #e2e8f0",
                                boxShadow:
                                  "0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 4px 10px -2px rgba(0, 0, 0, 0.06)",
                                overflow: "hidden",
                                zIndex: 50,
                                position: "relative",
                              }}
                            >
                              {/* Top Search Box */}
                              <div
                                style={{
                                  padding: "8px",
                                  borderBottom: "1px solid #f1f5f9",
                                  background: "#ffffff",
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    border: "1px solid #cbd5e1",
                                    borderRadius: "8px",
                                    padding: "7px 12px",
                                    background: "#ffffff",
                                  }}
                                >
                                  <svg
                                    width="15"
                                    height="15"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="#94a3b8"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <circle cx="11" cy="11" r="8" />
                                    <line
                                      x1="21"
                                      y1="21"
                                      x2="16.65"
                                      y2="16.65"
                                    />
                                  </svg>
                                  <input
                                    type="text"
                                    autoFocus
                                    placeholder="Search"
                                    value={tagSearchQueries[leave.id] || ""}
                                    onChange={(e) =>
                                      setTagSearchQueries((prev) => ({
                                        ...prev,
                                        [leave.id]: e.target.value,
                                      }))
                                    }
                                    style={{
                                      border: "none",
                                      outline: "none",
                                      width: "100%",
                                      fontSize: "14px",
                                      color: "#334155",
                                      background: "transparent",
                                    }}
                                  />
                                </div>
                              </div>

                              {/* Scrollable Employee Checkbox List */}
                              <div
                                style={{
                                  maxHeight: "230px",
                                  overflowY: "auto",
                                  padding: "0 12px",
                                }}
                              >
                                {/* Select All Row */}
                                {filteredEmployees.length > 0 && (
                                  <div
                                    onClick={() =>
                                      handleSelectAllFiltered(
                                        leave.id,
                                        filteredEmployees
                                      )
                                    }
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "12px",
                                      padding: "12px 4px",
                                      borderBottom: "1px solid #f1f5f9",
                                      cursor: "pointer",
                                      userSelect: "none",
                                    }}
                                  >
                                    <span
                                      style={{
                                        width: "18px",
                                        height: "18px",
                                        borderRadius: "4px",
                                        border: isAllFilteredSelected
                                          ? "1.5px solid #ef4444"
                                          : "1.5px solid #cbd5e1",
                                        background: isAllFilteredSelected
                                          ? "#fee2e2"
                                          : "#ffffff",
                                        color: "#ef4444",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "12px",
                                        fontWeight: "700",
                                        flexShrink: 0,
                                      }}
                                    >
                                      {isAllFilteredSelected && "✓"}
                                    </span>
                                    <span
                                      style={{
                                        fontSize: "14px",
                                        fontWeight: "600",
                                        color: "#0f172a",
                                      }}
                                    >
                                      Select All
                                    </span>
                                  </div>
                                )}

                                {/* Employee Rows */}
                                {filteredEmployees.length === 0 ? (
                                  <div
                                    style={{
                                      padding: "16px",
                                      textAlign: "center",
                                      color: "#94a3b8",
                                      fontSize: "13px",
                                    }}
                                  >
                                    No matching employees found
                                  </div>
                                ) : (
                                  filteredEmployees.map((emp) => {
                                    const isChecked = currentDraft.some(
                                      (id) => String(id) === String(emp.empid)
                                    );
                                    const initial = (emp.empname || "?")
                                      .charAt(0)
                                      .toUpperCase();
                                    const avatarBg = getAvatarColor(emp.empid);

                                    return (
                                      <div
                                        key={emp.empid}
                                        onClick={() =>
                                          toggleDraftEmployee(
                                            leave.id,
                                            emp.empid
                                          )
                                        }
                                        style={{
                                          display: "flex",
                                          alignItems: "center",
                                          gap: "12px",
                                          padding: "10px 4px",
                                          borderBottom: "1px solid #f1f5f9",
                                          cursor: "pointer",
                                          userSelect: "none",
                                        }}
                                      >
                                        {/* Custom Checkbox matching screenshot */}
                                        <span
                                          style={{
                                            width: "18px",
                                            height: "18px",
                                            borderRadius: "4px",
                                            border: isChecked
                                              ? "1.5px solid #ef4444"
                                              : "1.5px solid #cbd5e1",
                                            background: isChecked
                                              ? "#fee2e2"
                                              : "#ffffff",
                                            color: "#ef4444",
                                            display: "inline-flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            fontSize: "12px",
                                            fontWeight: "700",
                                            flexShrink: 0,
                                          }}
                                        >
                                          {isChecked && "✓"}
                                        </span>

                                        {/* Circular Initial Avatar */}
                                        <span
                                          style={{
                                            width: "26px",
                                            height: "26px",
                                            borderRadius: "50%",
                                            background: avatarBg,
                                            color: "#ffffff",
                                            display: "inline-flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            fontSize: "12px",
                                            fontWeight: "600",
                                            flexShrink: 0,
                                          }}
                                        >
                                          {initial}
                                        </span>

                                        {/* Employee Name & Role */}
                                        <div
                                          style={{
                                            display: "flex",
                                            flexDirection: "column",
                                          }}
                                        >
                                          <span
                                            style={{
                                              fontSize: "14px",
                                              color: "#1e293b",
                                              fontWeight: "400",
                                            }}
                                          >
                                            {emp.empname}
                                          </span>
                                          {emp.role && (
                                            <span
                                              style={{
                                                fontSize: "11px",
                                                color: "#94a3b8",
                                              }}
                                            >
                                              #{emp.empid} • {emp.role}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>

                              {/* Sticky Footer with Add & Cancel buttons */}
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "10px",
                                  padding: "10px 12px",
                                  background: "#ffffff",
                                  borderTop: "1px solid #f1f5f9",
                                  boxShadow: "0 -2px 6px rgba(0,0,0,0.03)",
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => confirmTagSelection(leave.id)}
                                  style={{
                                    background: "#ef2323",
                                    color: "#ffffff",
                                    border: "none",
                                    borderRadius: "8px",
                                    padding: "8px 20px",
                                    fontSize: "13px",
                                    fontWeight: "600",
                                    cursor: "pointer",
                                  }}
                                >
                                  Add
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cancelTagSelection(leave.id)}
                                  style={{
                                    background: "#ffffff",
                                    color: "#0f172a",
                                    border: "1px solid #cbd5e1",
                                    borderRadius: "8px",
                                    padding: "8px 18px",
                                    fontSize: "13px",
                                    fontWeight: "600",
                                    cursor: "pointer",
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}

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
                              Select employees from dropdown and click Add
                            </small>
                            <small
                              style={{
                                color: "#6366f1",
                                fontWeight: "500",
                                fontSize: "12px",
                              }}
                            >
                              {tagRequirementLabel}
                            </small>
                          </div>
                        </div>

                        <textarea
                          className="gm-textarea"
                          placeholder="Enter approval remarks or rejection feedback..."
                          value={comments[leave.id] || ""}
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
                            Approve Request
                          </button>
                        </div>
                      </div>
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