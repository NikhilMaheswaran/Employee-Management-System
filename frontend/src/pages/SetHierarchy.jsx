import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function SetHierarchy() {
  const { empid } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Parse query parameters for bulk selection
  const query = new URLSearchParams(location.search);
  const multipleEmpids = query.get("empids")?.split(",") || [];

  // Final Employee List Logic
  const employeeIds =
    multipleEmpids.length > 0 
      ? multipleEmpids 
      : empid 
        ? [empid] 
        : [];

  const [levels, setLevels] = useState([
    { role: "Manager" },
    { role: "HOD" },
    { role: "HR" },
    { role: "Director" },
  ]);

  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);

  /* ================= FETCH DATA ================= */
  const fetchData = async () => {
    try {
      setLoading(true);

      // ✅ CASE 1: SINGLE USER (Load existing hierarchy)
      if (employeeIds.length === 1) {
        const singleEmpid = employeeIds[0];
        
        const res = await api.get(`/hierarchy/${singleEmpid}`);
        const empRes = await api.get(`/admin/details/${singleEmpid}`);
        
        setEmployee(empRes.data.employee);

        const flowData = res.data.approval_flow;
        if (flowData && flowData !== "null") {
          try {
            const parsed = typeof flowData === "string" 
              ? JSON.parse(flowData) 
              : flowData;

            if (Array.isArray(parsed) && parsed.length > 0) {
              const cleaned = parsed.map((l) => ({ role: l.role }));
              setLevels(cleaned);
            }
          } catch (e) {
            console.error("JSON parse error:", flowData);
          }
        }
      } 
      // ✅ CASE 2: MULTIPLE USERS (Bulk Mode)
      else if (employeeIds.length > 1) {
        setEmployee({
          empname: `${employeeIds.length} Employees Selected`,
        });
      }
    } catch (err) {
      console.error("Error loading hierarchy:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Re-run if query params or route params change
  }, [location.search, empid]);

  /* ================= UPDATE ROLE ================= */
  const updateRole = (index, value) => {
    const updated = [...levels];
    updated[index].role = value;
    setLevels(updated);
  };

  /* ================= ADD LEVEL ================= */
  const addLevel = () => {
    setLevels([...levels, { role: "" }]);
  };

  /* ================= DELETE LEVEL ================= */
  const deleteLevel = (index) => {
    setLevels(levels.filter((_, i) => i !== index));
  };

  /* ================= SAVE ================= */
  const save = async () => {
    if (levels.some((l) => !l.role)) {
      alert("Please select roles for all levels.");
      return;
    }

    try {
      // ✅ SINGLE EMPLOYEE SAVE
      if (employeeIds.length === 1) {
        await api.post("/hierarchy/save", {
          empid: employeeIds[0],
          flow: levels,
        });
      } 
      // ✅ BULK SAVE
      else if (employeeIds.length > 1) {
        await api.post("/hierarchy/bulk-save", {
          empids: employeeIds,
          flow: levels,
        });
      } else {
        alert("No employees selected.");
        return;
      }

      alert("Workflow hierarchy updated successfully!");
      navigate("/admin");
    } catch (err) {
      console.error("Save error:", err);
      alert("Save failed. Please check if the bulk-save endpoint is implemented.");
    }
  };

  if (loading)
    return (
      <div className="loader-container">
        <div className="spinner"></div>
      </div>
    );

  return (
    <div className="hierarchy-root">
      <Navbar />

      <div className="hierarchy-container">
        <header className="hierarchy-header">
          <div className="header-info">
            <h1>Workflow Designer</h1>
            <p>
              Configuring approval sequence for{" "}
              <span className="emp-highlight">
                {employee?.empname || (employeeIds.length > 0 ? employeeIds.join(", ") : "None")}
              </span>
            </p>
          </div>

          <div className="steps-badge">
            <strong>{levels.length}</strong> Stages
          </div>
        </header>

        <div className="hierarchy-grid">
          <div className="hierarchy-main-card">
            <div className="timeline-wrapper">
              {levels.map((lvl, index) => (
                <div key={index} className="timeline-item">
                  <div className="timeline-left">
                    <div className="step-circle">{index + 1}</div>
                    {index !== levels.length - 1 && (
                      <div className="connector-line"></div>
                    )}
                  </div>

                  <div className="timeline-right">
                    <div className="level-card">
                      <div className="input-group">
                        <label>Authority Role</label>
                        <select
                          className="modern-select"
                          value={lvl.role || ""}
                          onChange={(e) => updateRole(index, e.target.value)}
                        >
                          <option value="">Select Role</option>
                          <option>Manager</option>
                          <option>HOD</option>
                          <option>HR</option>
                          <option>GM</option>
                          <option>Director</option>
                        </select>
                      </div>

                      {levels.length > 1 && (
                        <button
                          className="delete-btn"
                          onClick={() => deleteLevel(index)}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="actions-footer">
              <button className="btn-add" onClick={addLevel}>
                + Add Level
              </button>

              <div className="group-right">
                <button
                  className="btn-cancel"
                  onClick={() => navigate("/admin")}
                >
                  Cancel
                </button>

                <button className="btn-save" onClick={save}>
                  Publish Hierarchy
                </button>
              </div>
            </div>
          </div>

          <aside className="help-sidebar">
            <h3>Approval Logic</h3>
            <ul className="logic-list">
              <li>Sequence is followed from Level 1 to Level {levels.length}.</li>
              <li>Requests are only forwarded upon previous approval.</li>
              <li>Rejection at any stage kills the application.</li>
            </ul>

            <div className="warning-box">
              Approvers will be selected during leave application based on these roles.
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}