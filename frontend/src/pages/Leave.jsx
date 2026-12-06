import { useState, useEffect } from "react";
import Select from "react-select";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function Leave() {
  const storedUser = JSON.parse(localStorage.getItem("user") || "null");

  const [user, setUser] = useState(storedUser);
  const [reason, setReason] = useState("");
  const [region, setRegion] = useState("");
  const [project, setProject] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  // 1. Frontend State for Half Day
  const [halfDay, setHalfDay] = useState(false);

  const [approvers, setApprovers] = useState({});
  const [selectedApprovers, setSelectedApprovers] = useState({});
  const [tempApprovers, setTempApprovers] = useState({});
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locations, setLocations] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [allowBackdate, setAllowBackdate] = useState(false);

  // Modern UI adjustments for the searchable inputs
  const customSelectStyles = {
    control: (base, state) => ({
      ...base,
      background: "rgba(255, 255, 255, 0.9)",
      borderColor: state.isFocused ? "#6366f1" : "#e2e8f0",
      borderRadius: "12px",
      padding: "2px",
      minHeight: "44px", // Matches the height of typical premium input fields
      boxShadow: state.isFocused ? "0 0 0 4px rgba(99, 102, 241, 0.1)" : "none",
      transition: "all 0.3s ease",
      "&:hover": { borderColor: "#6366f1" },
    }),
    option: (base, { isFocused, isSelected }) => ({
      ...base,
      backgroundColor: isSelected ? "#6366f1" : isFocused ? "#f5f7ff" : "#fff",
      color: isSelected ? "#fff" : "#1e293b",
      cursor: "pointer",
      padding: "10px 15px",
      fontSize: "0.9rem",
    }),
  };

  const fetchFreshData = async () => {
    try {
      const res = await api.get(`/auth/user/${storedUser.empid}`);
      const parsedFlow = res.data.approval_flow
        ? typeof res.data.approval_flow === "string"
          ? JSON.parse(res.data.approval_flow)
          : res.data.approval_flow
        : [];

      const updated = { ...res.data, approval_flow: parsedFlow };
      setUser(updated);
      localStorage.setItem("user", JSON.stringify(updated));

      let selected = {};
      parsedFlow.forEach((lvl, i) => {
        if (lvl.user) {
          selected[i] = { value: lvl.user, label: "Loading..." };
        }
      });
      setSelectedApprovers(selected);
    } catch (err) {
      console.error("Error syncing user data:", err);
    }
  };

  const fetchUsersByRole = async (role) => {
    try {
      const res = await api.get(`/hierarchy/roles/${role}`);
      return res.data
        .filter((u) => String(u.empid) !== String(storedUser.empid))
        .map((u) => ({ value: u.empid, label: u.empname }));
    } catch {
      return [];
    }
  };

  const loadApprovers = async () => {
    if (!user?.approval_flow) return;
    let data = {};
    for (let lvl of user.approval_flow) {
      if (!data[lvl.role]) {
        data[lvl.role] = await fetchUsersByRole(lvl.role);
      }
    }
    setApprovers(data);
  };

  const fetchMasterData = async () => {
    try {
      const locRes = await api.get("/master/locations");
      const projRes = await api.get("/master/projects");

      // Format data into standard react-select structures { value, label }
      setLocations(
        locRes.data.map((loc) => ({
          value: loc.location_name,
          label: loc.location_name,
        })),
      );
      setProjectsList(
        projRes.data.map((proj) => ({
          value: proj.project_name,
          label: proj.project_name,
        })),
      );
    } catch (err) {
      console.error("Master data fetch failed");
    }
  };

  useEffect(() => {
    fetchFreshData();
    fetchMasterData(); // Safe location invocation inside a standard hook cycle
  }, []);

  useEffect(() => {
    loadApprovers();
  }, [user]);

  useEffect(() => {
    if (!approvers || !user?.approval_flow) return;
    let updated = {};
    user.approval_flow.forEach((lvl, i) => {
      const id = lvl.user;
      if (id && approvers[lvl.role]) {
        const found = approvers[lvl.role].find((u) => u.value == id);
        if (found) updated[i] = found;
      }
    });
    setSelectedApprovers(updated);
  }, [approvers]);

  /* ================= HANDLERS ================= */
  const handleSetApprovers = async () => {
    const flowLevels = user?.approval_flow || [];
    const assignedIndices = Object.keys(tempApprovers).filter(
      (key) => tempApprovers[key] !== null,
    );

    if (assignedIndices.length !== flowLevels.length) {
      alert(
        "❌ Selection Error: Please assign a person to every role in the sequence.",
      );
      return;
    }

    const values = Object.values(tempApprovers).map((v) => v?.value);

    if (values.includes(String(user.empid))) {
      alert("❌ Critical Error: You cannot assign yourself as an approver.");
      return;
    }

    if (new Set(values).size !== values.length) {
      alert(
        "❌ Logic Error: Duplicate approvers are not allowed in the sequence.",
      );
      return;
    }

    try {
      setSelectedApprovers(tempApprovers);
      setIsEditing(false);

      let payload = {};
      Object.entries(tempApprovers).forEach(([i, val]) => {
        payload[i] = val?.value;
      });

      await api.post("/hierarchy/save-approvers", {
        empid: user.empid,
        approvers: payload,
      });
      alert("Hierarchy Updated ✅");
    } catch {
      alert("Failed to save hierarchy.");
    }
  };

  const applyLeave = async () => {
    // 1. Initial empty-field validation
    if (!reason || !region || !project || !from || !to) {
      alert("Please fill all fields");
      return;
    }

    // ✅ Prevent end date before start date
    if (new Date(to) < new Date(from)) {
      alert("End Date cannot be earlier than Start Date");
      return;
    }

    // 3. Frontend Validation for Half Day
    if (halfDay && from !== to) {
      alert(
        "Half Day leave can only be applied when Start Date and End Date are the same."
      );
      return;
    }

    const currentApproverIds = Object.values(selectedApprovers).map(
      (v) => v?.value,
    );

    if (currentApproverIds.includes(String(user.empid))) {
      alert("❌ Submission Blocked: Self-approval detected.");
      return;
    }

    if (currentApproverIds.length !== user.approval_flow.length) {
      alert("Please complete the approval sequence in the sidebar first.");
      return;
    }

    setLoading(true);
    try {
      let payload = {};
      user.approval_flow.forEach((lvl, i) => {
        payload[i] = selectedApprovers[i]?.value;
      });

      // 4. Send Half Day Flag to Backend
      const res = await api.post("/leave-custom/apply", {
        empid: user.empid,
        reason,
        region, 
        project, 
        from_date: from,
        to_date: to,
        half_day: halfDay,
        approvers: payload,
      });

      alert(res.data.message);
      setReason("");
      setRegion("");
      setProject("");
      setFrom("");
      setTo("");
      setHalfDay(false); // Clear the half day state on successful submission
      fetchFreshData();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to apply");
    } finally {
      setLoading(false);
    }
  };

  const parsedFlow = user?.approval_flow || [];

  return (
    <div className="gm-dashboard-root">
      <Navbar />
      <div className="gm-main-container">
        <header className="gm-glass-header">
          <div className="gm-title-section">
            <h1>Leave Application</h1>
            <p>Request time-off and manage your approval hierarchy.</p>
          </div>
          <div className="gm-status-badge">
            CL Balance: <strong>{user?.balance_leave || 0} Days</strong>
          </div>
          <div className="gm-status-badge">
            LOP: <strong>{user?.lop || 0} Days</strong>
          </div>
        </header>

        <div className="leave-content-grid">
          <div className="gm-modern-card leave-apply-card">
            <div className="form-section-title">Request Details</div>

            <div className="form-grid">
              <div className="form-group full-width">
                <label>Reason for Leave</label>
                <textarea
                  className="gm-textarea"
                  placeholder="Explain why you need time off..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              {/* 🔍 Searchable Work Location Dropdown */}
              <div className="form-group">
                <label>Work Location / Region</label>
                <Select
                  options={locations}
                  value={
                    locations.find((option) => option.value === region) || null
                  }
                  onChange={(option) => setRegion(option ? option.value : "")}
                  styles={customSelectStyles}
                  placeholder="Search Location..."
                  isClearable
                />
              </div>

              {/* 🔍 Searchable Current Project Dropdown */}
              <div className="form-group">
                <label>Current Project</label>
                <Select
                  options={projectsList}
                  value={
                    projectsList.find((option) => option.value === project) ||
                    null
                  }
                  onChange={(option) => setProject(option ? option.value : "")}
                  styles={customSelectStyles}
                  placeholder="Search Project..."
                  isClearable
                />
              </div>

              {/* 📆 Flex Date Row & Neat Checkbox Placement */}
              <div className="form-group full-width" style={{ margin: 0 }}>
                <div 
                  className="date-flex-row" 
                  style={{ 
                    display: "flex", 
                    gap: "20px", 
                    width: "100%", 
                    flexWrap: "wrap" 
                  }}
                >
                  <div style={{ flex: "1 1 200px" }}>
                    <label style={{ display: "block", marginBottom: "8px" }}>Leave Start Date</label>
                    <input
                      type="date"
                      className="gm-input"
                      style={{ width: "100%" }}
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </div>

                  <div style={{ flex: "1 1 200px" }}>
                    <label style={{ display: "block", marginBottom: "8px" }}>Leave End Date</label>
                    <input
                      type="date"
                      min={from}
                      className="gm-input"
                      style={{ width: "100%" }}
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </div>

                  {/* 2. Properly Aligned Checkbox Element */}
                  <div 
                    style={{ 
                      flex: "1 1 200px", 
                      display: "flex", 
                      flexDirection: "column", 
                      justifyContent: "flex-end",
                      minHeight: "72px"
                    }}
                  >
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "10px",
                        cursor: "pointer",
                        height: "44px", // Perfect match to standard text inputs
                        fontWeight: "500",
                        userSelect: "none"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={halfDay}
                        onChange={(e) => setHalfDay(e.target.checked)}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      Apply as Half Day
                    </label>
                  </div>
                </div>

                {halfDay && (
                  <div style={{ marginTop: "6px" }}>
                    <small style={{ color: "#64748b", display: "block" }}>
                      💡 Half day option applies only when Start and End dates match.
                    </small>
                  </div>
                )}
              </div>
            </div>

            <div className="form-footer" style={{ marginTop: "24px" }}>
              <button
                className="btn-gm-approve apply-submit-btn"
                onClick={applyLeave}
                disabled={loading}
              >
                {loading ? (
                  <span className="spinner-mini"></span>
                ) : (
                  "Submit Request"
                )}
              </button>
            </div>
          </div>

          <aside className="leave-sidebar">
            <div className="workflow-card">
              <div
                className="workflow-header"
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "20px",
                }}
              >
                <h3 style={{ margin: 0 }}>Approval Sequence</h3>
                {!isEditing ? (
                  <button
                    className="gm-btn-edit-small"
                    onClick={() => {
                      setTempApprovers(selectedApprovers);
                      setIsEditing(true);
                    }}
                  >
                    ✏️ Edit
                  </button>
                ) : (
                  <button
                    className="gm-btn-save-small"
                    onClick={handleSetApprovers}
                  >
                    ✅ Save
                  </button>
                )}
              </div>

              <div className="workflow-steps">
                {parsedFlow.map((lvl, i) => (
                  <div key={i} className="workflow-item">
                    <div className="workflow-dot"></div>
                    <div className="workflow-info" style={{ width: "100%" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span className="workflow-role">{lvl.role}</span>
                        {i === 0 && (
                          <span 
                            style={{ 
                              fontSize: "0.75rem", 
                              backgroundColor: "#e0e7ff", 
                              color: "#4338ca", 
                              padding: "2px 6px", 
                              borderRadius: "4px",
                              fontWeight: "600"
                            }}
                          >
                            Reporting Manager
                          </span>
                        )}
                      </div>
                      {isEditing ? (
                        <div style={{ marginTop: "8px" }}>
                          <Select
                            options={approvers[lvl.role] || []}
                            value={tempApprovers[i] || null}
                            onChange={(val) =>
                              setTempApprovers((prev) => ({
                                ...prev,
                                [i]: val,
                              }))
                            }
                            styles={customSelectStyles}
                            placeholder={`Assign ${lvl.role}`}
                            isClearable={true}
                          />
                        </div>
                      ) : (
                        <span className="workflow-desc">
                          {selectedApprovers[i]?.label || "Not Assigned"}
                        </span>
                      )}
                    </div>
                    {i !== parsedFlow.length - 1 && (
                      <div className="workflow-line"></div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="policy-note-card">
              <h3>Submission Policy</h3>
              <ul>
                <li>Submit requests 48 hours in advance.</li>
                <li>Self-approval is strictly prohibited.</li>
                {/* <li>Ensure project handovers are documented.</li> */}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

