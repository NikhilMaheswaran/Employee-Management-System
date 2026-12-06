import { useEffect, useState, useMemo } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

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

export default function Director() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const [leaves, setLeaves] = useState([]);
  const [directorComments, setDirectorComments] = useState({});
  const [loading, setLoading] = useState(true);
  const [processedIds, setProcessedIds] = useState(new Set());

  // 🎛️ Layout View Switcher Engine ("card" or "table")
  const [viewMode, setViewMode] = useState("card");

  // 🔍 Filter: Show only unverified/pending requests
  const [filterPendingOnly, setFilterPendingOnly] = useState(false);

  // 👥 Selection State Vectors
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkAction, setBulkAction] = useState(null);
  const [bulkComment, setBulkComment] = useState("");

  // 👥 Dynamic Directory & Validation Sync Bounds Hooks
  const [employees, setEmployees] = useState([]);
  const [taggedUsers, setTaggedUsers] = useState({});
  const [draftTaggedUsers, setDraftTaggedUsers] = useState({});
  const [openDropdownId, setOpenDropdownId] = useState(null);
  const [tagSearchQueries, setTagSearchQueries] = useState({});

  const [settings, setSettings] = useState({
    min_tag_users: 1,
    max_tag_users: 10,
  });

  /* ================= FETCH DATA ================= */
  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leave-custom/pending");
      setLeaves(res.data);
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Error fetching Director custom leaves:", err);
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

  /* ================= HELPERS ================= */
  const isActionable = (leave) => {
    const logs =
      typeof leave.approval_logs === "string"
        ? JSON.parse(leave.approval_logs || "[]")
        : leave.approval_logs || [];

    const alreadyActed =
      logs.some((log) => String(log.user) === String(user.empid)) ||
      processedIds.has(leave.id) ||
      Boolean(leave.localStatus);
    return !alreadyActed;
  };

  const actionableLeaves = useMemo(
    () => leaves.filter(isActionable),
    [leaves, processedIds, user.empid],
  );

  // 🎯 Sort pending/actionable records to the top by default, then order by timing
  const displayedLeaves = useMemo(() => {
    const getTimestamp = (leave) =>
      leave.applied_on ? new Date(leave.applied_on).getTime() : Number(leave.id || 0);

    const sorted = [...leaves].sort((a, b) => {
      const aPending = isActionable(a) ? 0 : 1;
      const bPending = isActionable(b) ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return getTimestamp(b) - getTimestamp(a);
    });

    if (!filterPendingOnly) return sorted;
    return sorted.filter(isActionable);
  }, [leaves, filterPendingOnly, processedIds, user.empid]);

  const allActionableSelected =
    actionableLeaves.length > 0 && selectedIds.size === actionableLeaves.length;

  /* ================= SELECTION LOGIC ================= */
  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const selectAll = () => {
    if (selectedIds.size === actionableLeaves.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(actionableLeaves.map((l) => l.id)));
    }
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
        currentDraft.some((draftId) => String(draftId) === String(id)),
      );

    setDraftTaggedUsers((prev) => {
      if (allFilteredSelected) {
        return {
          ...prev,
          [leaveId]: currentDraft.filter(
            (id) => !filteredIds.some((fId) => String(fId) === String(id)),
          ),
        };
      } else {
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

  /* ================= BULK ACTION HANDLERS ================= */
  const openBulkModal = (type) => {
    if (selectedIds.size === 0) {
      alert("Please select at least one request.");
      return;
    }
    setBulkAction(type);
    setShowBulkModal(true);
  };

  const processBulkAction = async () => {
    const trimmedComment = bulkComment.trim();

    if (bulkAction === "REJECT" && !trimmedComment) {
      return alert("Common remarks are mandatory for bulk rejection.");
    }

    const confirmMsg =
      bulkAction === "APPROVE"
        ? `Approve ${selectedIds.size} selected requests?`
        : `Reject ${selectedIds.size} selected requests?`;

    if (!window.confirm(confirmMsg)) return;

    try {
      setLoading(true);
      const actionPath = bulkAction === "APPROVE" ? "approve" : "reject";
      const finalComment =
        trimmedComment || (bulkAction === "APPROVE" ? "Approved" : "");

      for (let id of selectedIds) {
        await api.put(`/leave-custom/${actionPath}/${id}`, {
          comment: finalComment,
          taggedUsers: [],
        });
      }

      alert(`Successfully processed ${selectedIds.size} requests.`);

      const newProcessed = new Set(processedIds);
      selectedIds.forEach((id) => newProcessed.add(id));
      setProcessedIds(newProcessed);

      setLeaves((prev) =>
        prev.map((l) =>
          selectedIds.has(l.id) ? { ...l, localStatus: bulkAction } : l,
        ),
      );

      setShowBulkModal(false);
      setBulkComment("");
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Bulk Action Error:", err);
      alert("An error occurred during bulk processing.");
    } finally {
      setLoading(false);
    }
  };

  /* ================= SINGLE ACTION HANDLERS ================= */
  const handleCommentChange = (id, value) => {
    setDirectorComments((prev) => ({ ...prev, [id]: value }));
  };

  const processAction = async (id, type) => {
    const rawComment = directorComments[id]?.trim() || "";
    const isApprove = type === "APPROVE";

    if (!isApprove && !rawComment) {
      return alert("⚠️ Final Remarks are mandatory for rejection.");
    }

    const activeTags =
      (taggedUsers[id]?.length > 0
        ? taggedUsers[id]
        : openDropdownId === id
          ? draftTaggedUsers[id]
          : []) || [];

    if (isApprove) {
      if (activeTags.length > 0 && activeTags.length > settings.max_tag_users) {
        return alert(
          `⚠️ Maximum ${settings.max_tag_users} tagged users allowed.`,
        );
      }
    }

    const confirmMsg = isApprove
      ? "Confirm final approval and balance deduction?"
      : "Confirm rejection of this request?";

    if (!window.confirm(confirmMsg)) return;

    try {
      const actionPath = isApprove ? "approve" : "reject";
      const res = await api.put(`/leave-custom/${actionPath}/${id}`, {
        comment: rawComment || (isApprove ? "Approved" : ""),
        taggedUsers: activeTags,
      });

      alert(res.data.message);

      setOpenDropdownId(null);
      setProcessedIds((prev) => new Set(prev).add(id));
      setLeaves((prev) =>
        prev.map((l) => (l.id === id ? { ...l, localStatus: type } : l)),
      );
    } catch (err) {
      alert(err.response?.data?.message || "System error.");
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
    <>
      <style>{`
        .director-header-layout {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }
        .director-title-block {
          flex: 1 1 auto;
          min-width: 240px;
        }
        .director-right-controls {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          margin-left: auto;
        }
        .bulk-control-bar-director {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 12px;
          align-items: center;
        }
        .bulk-select-label {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          color: #111827;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
          background: #ffffff;
          border: 1px solid #dbe3ef;
          border-radius: 7px;
          padding: 6px 10px;
          height: 34px;
          line-height: 1;
          white-space: nowrap;
        }
        .director-checkbox {
          appearance: none;
          -webkit-appearance: none;
          width: 15px;
          height: 15px;
          min-width: 15px;
          min-height: 15px;
          border: 2px solid #64748b;
          border-radius: 4px;
          background: #fff;
          display: inline-grid;
          place-content: center;
          cursor: pointer;
          transition: all 0.2s ease;
          margin: 0;
          position: relative;
          flex-shrink: 0;
        }
        .director-checkbox:hover { border-color: #2563eb; }
        .director-checkbox:checked { background: #2563eb; border-color: #2563eb; }
        .director-checkbox:checked::after { content: ""; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); margin-top: -1px; }
        .director-checkbox:focus-visible { outline: 3px solid rgba(37, 99, 235, 0.22); outline-offset: 2px; }
        .bulk-action-btn {
          height: 34px;
          min-height: 34px;
          padding: 0 12px !important;
          font-size: 12px !important;
          border-radius: 7px !important;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .director-toolbar-group {
          display: inline-flex;
          flex-direction: row;
          flex-wrap: nowrap;
          align-items: center;
          gap: 6px;
          background: #f1f5f9;
          padding: 4px;
          border-radius: 8px;
          border: 1px solid #e2e8f0;
        }
        .director-toolbar-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease-in-out;
        }
        .gm-modern-card { position: relative; overflow: visible; }
        .gm-card-select-wrap { position: absolute; top: 14px; right: 14px; z-index: 5; display: flex; align-items: center; justify-content: center; background: rgba(255, 255, 255, 0.96); border: 1px solid #dbe3ef; border-radius: 10px; padding: 8px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08); }
        .gm-modern-card.has-select-checkbox .gm-card-top { padding-right: 62px; }
        .gm-info-row-inline { display: flex; gap: 15px; margin-top: 15px; }
        .director-modal-actions { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
        .director-modal-textarea { width: 100%; min-height: 120px; padding: 12px; margin: 20px 0; border: 1px solid #cbd5e1; border-radius: 10px; resize: vertical; outline: none; }
        .director-modal-textarea:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12); }
        @media (max-width: 768px) {
          .director-toolbar-group { flex-wrap: wrap; }
          .bulk-control-bar-director { width: 100%; }
          .gm-info-row-inline { flex-direction: column; gap: 12px; }
          .gm-modern-card.has-select-checkbox .gm-card-top { padding-right: 58px; }
          .gm-card-select-wrap { top: 12px; right: 12px; padding: 7px; }
        }
        @media (max-width: 480px) {
          .gm-modern-card.has-select-checkbox .gm-card-top { padding-right: 54px; }
          .gm-card-select-wrap { border-radius: 8px; }
        }
      `}</style>

      <div className="gm-dashboard-root">
        <Navbar />
        <div className="gm-main-container">
          <header className="gm-glass-header director-header-layout">
            <div className="gm-title-section director-title-block">
              <h1>Director Sign-off</h1>
              <p>
                Final Dynamic Workflow Authorization & Organizational
                Finalization
              </p>

              {!loading && leaves.length > 0 && (
                <div className="bulk-control-bar-director">
                  <label className="bulk-select-label">
                    <input
                      type="checkbox"
                      className="director-checkbox"
                      onChange={selectAll}
                      checked={allActionableSelected}
                    />
                    <span>Select All Pending</span>
                  </label>
                  <button
                    className="btn-gm-approve bulk-action-btn"
                    onClick={() => openBulkModal("APPROVE")}
                  >
                    Approve ({selectedIds.size})
                  </button>
                  <button
                    className="btn-gm-reject bulk-action-btn"
                    onClick={() => openBulkModal("REJECT")}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>

            <div className="director-right-controls">
              {/* 🎛️ OPEN HORIZONTAL LAYOUT SWITCH & PENDING FILTER BAR */}
              <div className="director-toolbar-group">
                <button
                  type="button"
                  className="director-toolbar-btn"
                  onClick={() => setViewMode("card")}
                  style={{
                    border: "none",
                    background: viewMode === "card" ? "#ffffff" : "transparent",
                    color: viewMode === "card" ? "#0f172a" : "#64748b",
                    boxShadow:
                      viewMode === "card" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                  }}
                >
                  <span>🎴</span>
                  <span>Card View</span>
                </button>

                <button
                  type="button"
                  className="director-toolbar-btn"
                  onClick={() => setViewMode("table")}
                  style={{
                    border: "none",
                    background: viewMode === "table" ? "#ffffff" : "transparent",
                    color: viewMode === "table" ? "#0f172a" : "#64748b",
                    boxShadow:
                      viewMode === "table" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                  }}
                >
                  <span>📊</span>
                  <span>Grid Excel View</span>
                </button>

                <button
                  type="button"
                  className="director-toolbar-btn"
                  onClick={() => setFilterPendingOnly((prev) => !prev)}
                  style={{
                    borderRadius: "7px",
                    border: filterPendingOnly
                      ? "1px solid #4f46e5"
                      : "1px solid #cbd5e1",
                    background: filterPendingOnly ? "#4f46e5" : "#ffffff",
                    color: filterPendingOnly ? "#ffffff" : "#475569",
                    boxShadow: filterPendingOnly
                      ? "0 2px 4px rgba(79, 70, 229, 0.2)"
                      : "0 1px 2px rgba(0,0,0,0.05)",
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
                    {actionableLeaves.length}
                  </span>
                </button>
              </div>

              <div className="gm-status-badge">
                <span className="pulse-dot"></span>
                <strong>{actionableLeaves.length}</strong> Pending /{" "}
                <strong>{leaves.length}</strong> Total
              </div>
            </div>
          </header>

          {loading ? (
            <div className="gm-loader-wrapper">
              <div className="gm-spinner"></div>
            </div>
          ) : displayedLeaves.length === 0 ? (
            <div className="gm-empty-state">
              <div className="empty-illustration">🎯</div>
              <h3>
                {filterPendingOnly
                  ? "All Pending Requests Have Been Processed!"
                  : "Workflow Completed"}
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
                    <th style={{ padding: "12px 16px" }}>Select</th>
                    <th style={{ padding: "12px 16px" }}>Employee</th>
                    <th style={{ padding: "12px 16px" }}>Duration</th>
                    <th style={{ padding: "12px 16px" }}>Dates</th>
                    <th style={{ padding: "12px 16px" }}>Reason / Project</th>
                    <th style={{ padding: "12px 16px" }}>
                      Hierarchy Log State
                    </th>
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
                    const hasAlreadyActed = !isActionable(leave);
                    const finalStatus =
                      logs.find(
                        (log) => String(log.user) === String(user.empid),
                      )?.status || leave.localStatus;

                    return (
                      <tr
                        key={leave.id}
                        style={{
                          borderBottom: "1px solid #f1f5f9",
                          background: hasAlreadyActed ? "#f8fafc" : "#ffffff",
                          verticalAlign: "top",
                        }}
                      >
                        <td style={{ padding: "16px", textAlign: "center" }}>
                          {!hasAlreadyActed && (
                            <input
                              type="checkbox"
                              className="director-checkbox"
                              checked={selectedIds.has(leave.id)}
                              onChange={() => toggleSelect(leave.id)}
                            />
                          )}
                        </td>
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
                            {new Date(leave.to_date).toLocaleDateString(
                              "en-GB",
                            )}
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
                                placeholder="Director notes (optional for approval)..."
                                rows={1}
                                value={directorComments[leave.id] || ""}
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
                const hasAlreadyActed = !isActionable(leave);
                const finalStatus =
                  logs.find((log) => String(log.user) === String(user.empid))
                    ?.status || leave.localStatus;

                // Filtered employees for this card's dropdown
                const searchQuery = (
                  tagSearchQueries[leave.id] || ""
                ).toLowerCase();
                const filteredEmployees = employees.filter(
                  (emp) =>
                    (emp.empname || "").toLowerCase().includes(searchQuery) ||
                    String(emp.empid).toLowerCase().includes(searchQuery) ||
                    (emp.role || "").toLowerCase().includes(searchQuery),
                );

                const currentDraft = draftTaggedUsers[leave.id] || [];
                const isAllFilteredSelected =
                  filteredEmployees.length > 0 &&
                  filteredEmployees.every((emp) =>
                    currentDraft.some((id) => String(id) === String(emp.empid)),
                  );
                const isDropdownOpen = openDropdownId === leave.id;

                return (
                  <div
                    key={leave.id}
                    className={`gm-modern-card ${hasAlreadyActed ? "processed-card" : ""} ${!hasAlreadyActed ? "has-select-checkbox" : ""}`}
                  >
                    {!hasAlreadyActed && (
                      <div className="gm-card-select-wrap">
                        <input
                          type="checkbox"
                          className="director-checkbox"
                          checked={selectedIds.has(leave.id)}
                          onChange={() => toggleSelect(leave.id)}
                        />
                      </div>
                    )}

                    <div className="gm-card-top">
                      <div className="gm-user-info">
                        <div className="gm-avatar-glow">
                          {leave.empname?.charAt(0)}
                        </div>
                        <div>
                          <h4>{leave.empname}</h4>
                          <span className="gm-dept-tag">
                            ID: #{leave.empid} • {leave.designation}
                          </span>
                        </div>
                      </div>

                      <div className="gm-duration-pill">{leave.days} Days</div>
                    </div>
                    <div
                      className="gm-duration-pill"
                      style={{
                        fontSize: "12px",
                        color: "#64748b",
                        marginBottom: "16px",
                        display: "block",
                      }}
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

                    <div className="gm-date-range">
                      <div className="date-block">
                        <label>From</label>
                        <span>
                          {new Date(leave.from_date).toLocaleDateString(
                            "en-GB",
                            { day: "2-digit", month: "short", year: "numeric" },
                          )}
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

                    <div className="gm-info-row-inline">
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
                                    Awaiting sign-off...
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 👥 MODERN SEGMENTED HISTORY OBSERVER DISPLAY */}
                    {leave.tagged_users?.length > 0 &&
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
                      })()}

                    <div className="gm-input-section">
                      {hasAlreadyActed ? (
                        <div
                          className={`status-notice-badge ${finalStatus?.includes("APPROVE") || finalStatus === "Approved" ? "bg-success" : "bg-danger"}`}
                        >
                          {finalStatus?.includes("APPROVE") ||
                          finalStatus === "Approved"
                            ? "✅ APPROVED"
                            : "❌ REJECTED"}
                        </div>
                      ) : (
                        <>
                          <div
                            className="gm-action-btns"
                            style={{ display: "flex", flexDirection: "column" }}
                          >
                            {/* ==========================================================
                                👥 MULTI-SELECT SEARCH DROPDOWN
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
                                👥 Tag Employees 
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
                                  {(taggedUsers[leave.id] || []).length ===
                                  0 ? (
                                    <span
                                      style={{
                                        color: "#94a3b8",
                                        fontSize: "13px",
                                      }}
                                    >
                                      Select employees to tag (Optional)...
                                    </span>
                                  ) : (
                                    (taggedUsers[leave.id] || []).map(
                                      (empId) => {
                                        const matchingEmp = employees.find(
                                          (e) =>
                                            String(e.empid) === String(empId),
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
                                                      String(id) !==
                                                      String(empId),
                                                  ),
                                                }));
                                                setDraftTaggedUsers((prev) => ({
                                                  ...prev,
                                                  [leave.id]: (
                                                    prev[leave.id] || []
                                                  ).filter(
                                                    (id) =>
                                                      String(id) !==
                                                      String(empId),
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
                                      },
                                    )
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

                              {/* Dropdown Panel */}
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
                                            filteredEmployees,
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
                                          (id) =>
                                            String(id) === String(emp.empid),
                                        );
                                        const initial = (emp.empname || "?")
                                          .charAt(0)
                                          .toUpperCase();
                                        const avatarBg = getAvatarColor(
                                          emp.empid,
                                        );

                                        return (
                                          <div
                                            key={emp.empid}
                                            onClick={() =>
                                              toggleDraftEmployee(
                                                leave.id,
                                                emp.empid,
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
                                      onClick={() =>
                                        confirmTagSelection(leave.id)
                                      }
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
                                      onClick={() =>
                                        cancelTagSelection(leave.id)
                                      }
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
                                    color: "#10b981",
                                    fontWeight: "600",
                                    fontSize: "12px",
                                  }}
                                >
                                  Tagging is optional
                                </small>
                              </div>
                            </div>

                            {/* 📝 REMARKS TEXTAREA (OPTIONAL FOR APPROVAL, REQUIRED FOR REJECTION) */}
                            <textarea
                              className="gm-textarea"
                              placeholder="Remarks (Optional for approval, mandatory for rejection)..."
                              value={directorComments[leave.id] || ""}
                              onChange={(e) =>
                                handleCommentChange(leave.id, e.target.value)
                              }
                            />

                            <div
                              style={{
                                display: "flex",
                                gap: "10px",
                                width: "100%",
                              }}
                            >
                              <button
                                className="btn-gm-reject"
                                style={{ flex: 1 }}
                                onClick={() =>
                                  processAction(leave.id, "REJECT")
                                }
                              >
                                Reject
                              </button>
                              <button
                                className="btn-gm-approve"
                                style={{ flex: 2 }}
                                onClick={() =>
                                  processAction(leave.id, "APPROVE")
                                }
                              >
                                Final Approval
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

      {/* ==================================================
          📦 BULK PROCESSING WINDOW OVERLAY MODAL
         ================================================== */}
      {showBulkModal && (
        <div
          className="modal-overlay"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            backgroundColor: "rgba(0,0,0,0.7)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
            padding: "16px",
          }}
        >
          <div
            className="modal-box"
            style={{
              background: "white",
              padding: "30px",
              borderRadius: "15px",
              width: "100%",
              maxWidth: "500px",
            }}
          >
            <h2 style={{ color: "#1e293b" }}>
              {bulkAction === "APPROVE"
                ? "Bulk Final Approval"
                : "Bulk Rejection"}
            </h2>
            <p style={{ color: "#64748b", marginTop: "8px" }}>
              Processing <strong>{selectedIds.size}</strong> requests.
            </p>

            <textarea
              className="director-modal-textarea"
              placeholder={
                bulkAction === "APPROVE"
                  ? "Common remarks (Optional)..."
                  : "Common remarks (Mandatory)..."
              }
              value={bulkComment}
              onChange={(e) => setBulkComment(e.target.value)}
            />

            <div className="director-modal-actions">
              <button
                onClick={() => setShowBulkModal(false)}
                style={{ padding: "10px 20px", cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                onClick={processBulkAction}
                className={
                  bulkAction === "APPROVE" ? "btn-gm-approve" : "btn-gm-reject"
                }
                style={{
                  padding: "10px 20px",
                  cursor: "pointer",
                  color: "white",
                }}
              >
                Confirm {bulkAction}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}