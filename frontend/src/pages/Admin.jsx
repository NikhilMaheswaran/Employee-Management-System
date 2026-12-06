import { useState, useEffect } from "react";
import api from "../services/api";
import * as XLSX from "xlsx";
import Navbar from "../components/Navbar";

export default function Admin() {
  const [employees, setEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [editing, setEditing] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false); // 🆕 Handles Add Staff Slide-out
  const [viewing, setViewing] = useState(false);
  const [details, setDetails] = useState(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showResetModal, setShowResetModal] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showControlsPopup, setShowControlsPopup] = useState(false);
  const [autoLogoutTime, setAutoLogoutTime] = useState(10);
  const [forceLogoutEmpid, setForceLogoutEmpid] = useState("");
  const [forceLogoutSearch, setForceLogoutSearch] = useState("");
  const [showLogoutDropdown, setShowLogoutDropdown] = useState(false);
  const [newLocation, setNewLocation] = useState("");
  const [newProject, setNewProject] = useState("");
  const [showMasterPopup, setShowMasterPopup] = useState(false);
  const [locations, setLocations] = useState([]);
  const [taggedCancelEnabled, setTaggedCancelEnabled] = useState(false);

  const [projects, setProjects] = useState([]);

  // ✅ Bulk Selection States
  const [selectedEmployees, setSelectedEmployees] = useState(new Set());
  const [uploadFile, setUploadFile] = useState(null);
  const [validationErrors, setValidationErrors] = useState([]);
  const [validRows, setValidRows] = useState([]);
  const [showValidationPopup, setShowValidationPopup] = useState(false);
  const [mailEnabled, setMailEnabled] = useState(true);
  const [backdateHours, setBackdateHours] = useState(4);
  const currentUser = JSON.parse(localStorage.getItem("user") || "null");

  // 🔍 Individual Column Filter States
  const [columnFilters, setColumnFilters] = useState({
    name: "",
    role: "",
    designation: "",
    department: "",
    cl: "",
    sl: "",
    lop: "",
    balance: "",
    status: "",
  });

  const initialFormState = {
    empid: "",
    empname: "",
    email: "",
    phone: "",
    designation: "",
    department: "",
    doj: "",
    role: "Employee",
    cl: 0.0,
    sl: 0.0,
    lop: 0.0,
    balance_leave: 0.0,
    password: "",
  };

  const [form, setForm] = useState(initialFormState);

  useEffect(() => {
    fetchEmployees();
    fetchMailStatus();
    fetchLocations();
    fetchProjects();
    fetchSettings();
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await api.get("/admin/employees");
      setEmployees(res.data);
    } catch (err) {
      console.error("Error fetching employees");
    }
  };

  const fetchMailStatus = async () => {
    try {
      const res = await api.get("/admin/mail-status");
      setMailEnabled(res.data.enabled);
    } catch (err) {
      console.error("Failed to fetch mail status");
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await api.get("/admin/settings/tagging");

      console.log("SETTINGS RESPONSE:", res.data);

      setTaggedCancelEnabled(Boolean(res.data.tagged_cancel_enabled));

      setBackdateHours(Number(res.data.backdate_auto_disable_hours || 4));

      setAutoLogoutTime(Number(res.data.auto_logout_minutes || 10));
    } catch (err) {
      console.error(err);
    }
  };

  const handleColumnFilterChange = (e) => {
    const { name, value } = e.target;
    setColumnFilters((prev) => ({ ...prev, [name]: value }));
  };

  // 🎛️ Combined Dynamic Filter Execution
  const displayedEmployees = employees.filter((emp) => {
    const matchesTopSearch =
      searchTerm === "" ||
      (emp.empname || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(emp.empid).includes(searchTerm);

    const matchesName = (emp.empname || "")
      .toLowerCase()
      .includes(columnFilters.name.toLowerCase());
    const matchesRole =
      columnFilters.role === "" ||
      (emp.role || "").toLowerCase() === columnFilters.role.toLowerCase();
    const matchesDesignation = (emp.designation || "")
      .toLowerCase()
      .includes(columnFilters.designation.toLowerCase());
    const matchesDepartment = (emp.department || "")
      .toLowerCase()
      .includes(columnFilters.department.toLowerCase());
    const matchesCL =
      columnFilters.cl === "" || String(emp.cl).includes(columnFilters.cl);

    const matchesSL =
      columnFilters.sl === "" || String(emp.sl).includes(columnFilters.sl);

    const matchesLOP =
      columnFilters.lop === "" || String(emp.lop).includes(columnFilters.lop);

    const matchesBalance =
      columnFilters.balance === "" ||
      String(emp.balance_leave).includes(columnFilters.balance);
    const matchesStatus =
      columnFilters.status === "" ||
      (emp.status || "Active").toLowerCase() ===
        columnFilters.status.toLowerCase();

    return (
      matchesTopSearch &&
      matchesName &&
      matchesRole &&
      matchesDesignation &&
      matchesDepartment &&
      matchesCL &&
      matchesSL &&
      matchesLOP &&
      matchesBalance &&
      matchesStatus
    );
  });

  const handleDownloadAll = async () => {
    try {
      const res = await api.get("/admin/download-all", {
        responseType: "blob",
        params: { startDate, endDate },
      });

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Full_Report_${startDate || "all"}_to_${endDate || "all"}.xlsx`,
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert("Download failed. Please check the date range.");
    }
  };

  const viewDetails = async (empid) => {
    try {
      const res = await api.get(`/admin/details/${empid}`);
      setDetails(res.data);
      setViewing(true);
    } catch (err) {
      alert("Failed to load details");
    }
  };

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const canModify = (targetUser) => {
    if (!currentUser || currentUser.empid === targetUser.empid) return false;

    const roleRank = {
      SuperAdmin: 6,
      Admin: 5,
      HR: 4,
      GM: 3,
      Director: 3,
      HOD: 2,
      Manager: 2,
      Employee: 1,
    };

    const currentRank = roleRank[currentUser.role] || 0;
    const targetRank = roleRank[targetUser.role] || 0;

    if (currentUser.role === "SuperAdmin") return true;
    if (currentUser.role === "Admin")
      return !["SuperAdmin", "Admin"].includes(targetUser.role);

    return currentRank > targetRank;
  };

  const closeFormDrawer = () => {
    setIsDrawerOpen(false);
    setEditing(false);
    setForm(initialFormState);
  };

  const handleAddEmployee = async () => {
    try {
      await api.post("/admin/add-employee", form);
      alert("Employee added successfully. Please set their approval flow.");
      closeFormDrawer();
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Error adding employee");
    }
  };
  const toggleTaggedCancel = async () => {
    try {
      const newValue = !taggedCancelEnabled;

      await api.put("/admin/tagging-cancel", {
        tagged_cancel_enabled: newValue ? 1 : 0,
      });

      setTaggedCancelEnabled(newValue);

      alert(`Tagged leave cancellation ${newValue ? "enabled" : "disabled"}`);
    } catch (err) {
      alert("Failed to update setting");
    }
  };
  const openEdit = (emp) => {
    if (!canModify(emp)) return;
    setForm({
      ...emp,
      doj: emp.doj ? emp.doj.split("T")[0] : "",
      password: "",
    });
    setEditing(true);
    setIsDrawerOpen(true); // Open panel layout in edit mode
  };

  const handleUpdateEmployee = async () => {
    try {
      await api.put(`/admin/edit/${form.empid}`, form);
      alert("Employee updated successfully");
      closeFormDrawer();
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Error updating employee");
    }
  };

  const deleteEmployee = async (empid) => {
    const target = employees.find((e) => e.empid === empid);
    if (!canModify(target)) return;
    if (!window.confirm("Mark this employee as inactive?")) return;
    try {
      await api.delete(`/admin/delete/${empid}`);
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Error deleting");
    }
  };

  const handleDownloadProfile = async () => {
    try {
      const res = await api.get(`/admin/download/${details.employee.empid}`, {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `profile_${details.employee.empid}.xlsx`;
      a.click();
    } catch (err) {
      alert("Download failed");
    }
  };

  const toggleMailService = async () => {
    try {
      const newStatus = !mailEnabled;
      const confirmAction = window.confirm(
        `Are you sure you want to ${newStatus ? "enable" : "disable"} all application mails?`,
      );
      if (!confirmAction) return;

      const res = await api.put("/admin/toggle-mail", { enabled: newStatus });
      setMailEnabled(newStatus);
      alert(res.data.message);
      fetchMailStatus();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to update mail setting");
    }
  };

  const handleDownloadLeaves = async () => {
    try {
      const res = await api.get(
        `/admin/download-leaves/${details.employee.empid}`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `leaves_${details.employee.empid}.xlsx`;
      a.click();
    } catch (err) {
      alert("Download failed");
    }
  };

  const downloadSampleExcel = () => {
    const sampleData = [
      {
        empid: "EMP001",
        empname: "John Doe",
        designation: "Software Engineer",
        department: "IT",
        doj: "2026-05-20",
        status: "Active",
        cl: 5,
        sl: 4,
        lop: 0,
        balance_leave: 9,
        email: "john@example.com",
        phone: "9876543210",
        role: "Employee",
      },
    ];
    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Employees");
    XLSX.writeFile(workbook, "Employee_Bulk_Upload_Template.xlsx");
  };

  const handleResetPassword = async () => {
    if (selectedEmployees.size === 0) return alert("Please select employees");
    if (!newPass || !confirmPass) return alert("Please fill all fields");
    if (newPass !== confirmPass) return alert("Passwords do not match");

    const confirmReset = window.confirm(
      `Reset password for ${selectedEmployees.size} employees?`,
    );
    if (!confirmReset) return;

    try {
      const res = await api.put("/admin/reset-password-selected", {
        empids: [...selectedEmployees],
        newPassword: newPass,
      });
      alert(res.data.message);
      setShowResetModal(false);
      setNewPass("");
      setConfirmPass("");
      setSelectedEmployees(new Set());
    } catch (err) {
      alert(err.response?.data?.message || "Reset failed");
    }
  };

  const toggleEmployeeSelection = (empid) => {
    setSelectedEmployees((prev) => {
      const updated = new Set(prev);
      if (updated.has(empid)) updated.delete(empid);
      else updated.add(empid);
      return updated;
    });
  };

  const handleSelectAllEmployees = () => {
    if (selectedEmployees.size === displayedEmployees.length) {
      setSelectedEmployees(new Set());
    } else {
      setSelectedEmployees(new Set(displayedEmployees.map((emp) => emp.empid)));
    }
  };

  const handleBulkDelete = async () => {
    if (selectedEmployees.size === 0) return alert("Please select employees");
    const confirmDelete = window.confirm(
      `Are you sure you want to delete ${selectedEmployees.size} employees?\n\nThis action cannot be undone.`,
    );
    if (!confirmDelete) return alert("Bulk delete cancelled");

    try {
      await api.delete("/admin/bulk-delete", {
        data: { empids: [...selectedEmployees] },
      });
      alert("Employees deleted successfully");
      setSelectedEmployees(new Set());
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Bulk delete failed");
    }
  };

  const handleBulkUpload = async () => {
    try {
      const correctedErrorRows = validationErrors.map((err) => err.data);
      const finalRows = [...validRows, ...correctedErrorRows];
      const emailSet = new Set();
      const empidSet = new Set();

      for (const row of finalRows) {
        const empid = row.empid ? String(row.empid).trim() : "";
        const email = row.email ? String(row.email).trim() : "";

        if (empid) {
          if (empidSet.has(empid))
            return alert(`Duplicate Employee ID found: ${empid}`);
          empidSet.add(empid);
        }
        if (email && email !== "NA" && email !== "N/A") {
          if (emailSet.has(email))
            return alert(`Duplicate Email found: ${email}`);
          emailSet.add(email);
        }
      }

      const res = await api.post("/admin/bulk-upload-corrected", {
        employees: finalRows,
      });
      setShowValidationPopup(false);
      setValidationErrors([]);
      setValidRows([]);
      setUploadFile(null);
      fetchEmployees();
      alert(res.data.message);
    } catch (err) {
      alert(err.response?.data?.message || "Bulk upload failed");
    }
  };

  const handleValidateExcel = async () => {
    if (!uploadFile) return alert("Select excel file");
    const formData = new FormData();
    formData.append("file", uploadFile);

    try {
      const res = await api.post("/admin/validate-bulk-upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setValidationErrors(res.data.errors);
      setValidRows(res.data.validRows);
      setShowValidationPopup(true);
    } catch (err) {
      alert("Validation failed");
    }
  };

  const handleBulkInactive = async () => {
    if (selectedEmployees.size === 0) return alert("Please select employees");
    const confirmInactive = window.confirm(
      `Mark ${selectedEmployees.size} employees as inactive?`,
    );
    if (!confirmInactive) return alert("Bulk inactive operation cancelled");

    try {
      await api.put("/admin/bulk-inactive", { empids: [...selectedEmployees] });
      alert("Employees marked inactive");
      setSelectedEmployees(new Set());
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Bulk inactive failed");
    }
  };

  const reactivateEmployee = async (empid) => {
    const target = employees.find((e) => e.empid === empid);
    if (!canModify(target)) return;

    const confirmReactivate = window.confirm("Reactivate this employee?");
    if (!confirmReactivate) return;

    try {
      const res = await api.put(`/admin/reactivate/${empid}`);
      alert(res.data.message);
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Reactivation failed");
    }
  };

  const handleBulkHierarchy = () => {
    if (selectedEmployees.size === 0) return alert("Please select employees");
    const ids = [...selectedEmployees].join(",");
    window.location.href = `/set-hierarchy?empids=${ids}`;
  };
  const fetchLocations = async () => {
    try {
      const res = await api.get("/master/locations");

      setLocations(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchProjects = async () => {
    try {
      const res = await api.get("/master/projects");

      setProjects(res.data);
    } catch (err) {
      console.error(err);
    }
  };
  return (
    <div
      className="admin-page-wrapper"
      style={{
        width: "100%",
        maxWidth: "1600px",
        margin: "0 auto",
        padding: "0 20px",
      }}
    >
      <Navbar />
      <div className="admin-main-container">
        <header className="admin-header-responsive">
          <div
            className="header-branding"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              flexWrap: "wrap",
              gap: "15px",
            }}
          >
            <div>
              <h1>Employee Management</h1>
              <span className="badge">{displayedEmployees.length} Total</span>
            </div>

            {/* ➕ Integrated Main Form Trigger Button */}
            <button
              className="open-drawer-btn1"
              onClick={() => {
                setEditing(false);
                setIsDrawerOpen(true);
              }}
            >
              ➕ Add New Employee
            </button>
          </div>

          <div className="admin-controls-grid">
            {/* Group 1: Date Filters */}
            <div className="control-card filter-section">
              <label className="section-label">Date Filter</label>
              <div className="input-group">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <span className="to-text">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <button className="btn-download" onClick={handleDownloadAll}>
                ⬇️ Report
              </button>
            </div>

            {/* Group 4: Bulk Upload */}
            <div className="control-card upload-section">
              <label className="section-label">Bulk Upload</label>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => setUploadFile(e.target.files[0])}
              />
              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  marginTop: "10px",
                  flexWrap: "wrap",
                }}
              >
                <button className="btn-download" onClick={downloadSampleExcel}>
                  📄 Sample Format
                </button>
                <button
                  className="btn-bulk btn-gear"
                  onClick={handleValidateExcel}
                >
                  ⬆ Upload Excel
                </button>
              </div>
            </div>

            {/* Group 2: Bulk Actions */}
            <div
              className={`control-card bulk-section ${selectedEmployees.size > 0 ? "active" : ""}`}
            >
              <label className="section-label">
                Bulk Actions ({selectedEmployees.size})
              </label>
              <div className="button-group">
                <button
                  className="btn-bulk btn-pass"
                  onClick={() => setShowResetModal(true)}
                >
                  🔐 Reset
                </button>
                <button
                  className="btn-bulk btn-off"
                  onClick={handleBulkInactive}
                >
                  🚫 Inactive
                </button>
                <button
                  className="btn-bulk btn-gear"
                  onClick={handleBulkHierarchy}
                >
                  ⚙️ Hierarchy
                </button>
                {currentUser?.role === "SuperAdmin" && (
                  <button
                    className="btn-bulk btn-trash"
                    onClick={handleBulkDelete}
                  >
                    🗑 Delete
                  </button>
                )}
              </div>
              
            </div>
            <button
              className="btn-bulk btn-gear"
              onClick={() => setShowMasterPopup(true)}
            >
              📂 Add Location & Project
            </button>

            {/* Group 3: Mail Configuration */}
            <div className="search-section">
              {/* System Controls */}
              {currentUser?.role === "SuperAdmin" && (
                <div className="control-card">
                  <label className="section-label">System Controls</label>

                  <button
                    className="btn-bulk btn-gear"
                    onClick={() => setShowControlsPopup(true)}
                  >
                    ⚙️ Open Controls
                  </button>
                </div>
              )}
            </div>
            
          </div>
          
        </header>

        {/* --- FULL SCREEN 100% RESPONSIVE DATA TABLE --- */}
        <main className="table-container1">
          <div className="table-card1">
            <table className="modern-table1">
              <thead>
                <tr className="header-title-row1">
                  <th>User Name</th>
                  <th>Organisation Role</th>
                  <th>Designation</th>
                  <th>Department</th>
                  <th>CL</th>
                  <th>SL</th>
                  <th>LOP</th>
                  <th>Balance</th>
                  <th>Status</th>
                  <th className="text-right1">Workflow & Actions</th>
                  <th className="checkbox-cell1">Select All</th>
                </tr>
                <tr className="header-filter-row1">
                  <td>
                    <div className="filter-search-wrapper1">
                      <input
                        type="text"
                        name="name"
                        placeholder="🔍Search Name..."
                        value={columnFilters.name}
                        onChange={handleColumnFilterChange}
                      />
                    </div>
                  </td>
                  <td>
                    <select
                      name="role"
                      value={columnFilters.role}
                      onChange={handleColumnFilterChange}
                    >
                      <option value="">Select Role</option>
                      <option value="Employee">Employee</option>
                      {/* <option value="HOD">HOD</option> */}
                      <option value="Manager">Manager</option>
                      <option value="HR">HR</option>
                      {/* <option value="GM">GM</option> */}
                      <option value="Director">Director</option>
                      <option value="Admin">Admin</option>
                      <option value="SuperAdmin">SuperAdmin</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      name="designation"
                      placeholder="Search..."
                      value={columnFilters.designation}
                      onChange={handleColumnFilterChange}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      name="department"
                      placeholder="Search..."
                      value={columnFilters.department}
                      onChange={handleColumnFilterChange}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="any"
                      name="cl"
                      placeholder="0.0"
                      value={columnFilters.cl}
                      onChange={handleColumnFilterChange}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="any"
                      name="sl"
                      placeholder="0.0"
                      value={columnFilters.sl}
                      onChange={handleColumnFilterChange}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="any"
                      name="lop"
                      placeholder="0.0"
                      value={columnFilters.lop}
                      onChange={handleColumnFilterChange}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="any"
                      name="balance"
                      placeholder="0.0"
                      value={columnFilters.balance}
                      onChange={handleColumnFilterChange}
                    />
                  </td>
                  <td>
                    <select
                      name="status"
                      value={columnFilters.status}
                      onChange={handleColumnFilterChange}
                    >
                      <option value="">Status</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </td>
                  <td>
                    <button
                      className="clear-filters-btn1"
                      type="button"
                      onClick={() =>
                        setColumnFilters({
                          name: "",
                          role: "",
                          designation: "",
                          department: "",
                          cl: "",
                          sl: "",
                          lop: "",
                          balance: "",
                          status: "",
                        })
                      }
                    >
                      Clear filters🧹
                    </button>
                  </td>
                  <td className="checkbox-cell1">
                    <input
                      type="checkbox"
                      checked={
                        displayedEmployees.filter(
                          (emp) =>
                            emp.role !== "SuperAdmin" &&
                            String(emp.empid) !== String(currentUser.empid),
                        ).length > 0 &&
                        selectedEmployees.size ===
                          displayedEmployees.filter(
                            (emp) =>
                              emp.role !== "SuperAdmin" &&
                              String(emp.empid) !== String(currentUser.empid),
                          ).length
                      }
                      onChange={handleSelectAllEmployees}
                    />
                  </td>
                </tr>
              </thead>
              <tbody>
                {displayedEmployees.length === 0 ? (
                  <tr>
                    <td colSpan="11" className="empty-table-cell">
                      No employee matching selected filter settings.
                    </td>
                  </tr>
                ) : (
                  displayedEmployees.map((emp) => {
                    const allowed = canModify(emp);
                    return (
                      <tr
                        key={emp.empid}
                        className={!allowed ? "row-disabled" : ""}
                        style={{
                          backgroundColor: !allowed ? "#fafafa" : "transparent",
                        }}
                      >
                        <td>
                          <div className="user-info1">
                            <div className="user-avatar1">
                              {emp.empname?.[0]}
                            </div>
                            <div className="user-details1">
                              <span className="name1">{emp.empname}</span>
                              <span className="id1">#{emp.empid}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="role-cell1">
                            <span className={`badge ${emp.role.toLowerCase()}`}>
                              {emp.role}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="designation-text">
                            {emp.designation}
                          </span>
                        </td>
                        <td>
                          <span className="designation-text">
                            {emp.department}
                          </span>
                        </td>
                        <td className="numbers-weight">{emp.cl}</td>
                        <td className="numbers-weight">{emp.sl}</td>
                        <td className="numbers-weight">{emp.lop}</td>
                        <td className="numbers-weight highlight-balance">
                          <span className="balance-cell">
                            {emp.balance_leave}d
                          </span>
                        </td>
                        <td>
                          <span
                            className={`status-pill ${emp.status === "Inactive" ? "rejected" : "approved"}`}
                          >
                            {emp.status || "Active"}
                          </span>
                        </td>
                        <td
                          className="text-right1"
                          style={{ overflow: "visible" }}
                        >
                          <div className="action-row">
                            <button
                              className="action-btn-hierarchy-modern"
                              disabled={!allowed}
                              onClick={() =>
                                (window.location.href = `/set-hierarchy/${emp.empid}`)
                              }
                            >
                              ⚙️ Flow
                            </button>
                            <button
                              className="action-btn-view"
                              onClick={() => viewDetails(emp.empid)}
                            >
                              View
                            </button>
                            <button
                              className="action-btn-edit"
                              disabled={!allowed}
                              onClick={() => openEdit(emp)}
                            >
                              Edit
                            </button>
                            {emp.status === "Inactive" ? (
                              <button
                                className="action-btn-edit reactivate-btn"
                                disabled={!allowed}
                                onClick={() => reactivateEmployee(emp.empid)}
                              >
                                Reactivate
                              </button>
                            ) : (
                              <button
                                className="action-btn-delete"
                                disabled={!allowed}
                                onClick={() => deleteEmployee(emp.empid)}
                              >
                                Inactive
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="checkbox-cell">
                          <input
                            type="checkbox"
                            disabled={
                              emp.role === "SuperAdmin" ||
                              String(emp.empid) === String(currentUser.empid)
                            }
                            checked={selectedEmployees.has(emp.empid)}
                            onChange={() => toggleEmployeeSelection(emp.empid)}
                            style={{
                              cursor:
                                emp.role === "SuperAdmin" ||
                                String(emp.empid) === String(currentUser.empid)
                                  ? "not-allowed"
                                  : "pointer",
                              opacity:
                                emp.role === "SuperAdmin" ||
                                String(emp.empid) === String(currentUser.empid)
                                  ? 0.5
                                  : 1,
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </main>

        {/* ==========================================================================
           🆕 SLIDE-OUT DRAWER REGISTRATION PANEL OVERLAY
           ========================================================================== */}
        <div
          className={`drawer-overlay1 ${isDrawerOpen ? "open" : ""}`}
          onClick={closeFormDrawer}
        >
          <aside
            className="drawer-content1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header1">
              <h3>
                {editing
                  ? "✏️ Edit Employee Profile"
                  : "👤 Register New Staff Account"}
              </h3>
              <button className="drawer-close-btn1" onClick={closeFormDrawer}>
                ✕
              </button>
            </div>

            <div className="drawer-scroll-area1">
              <div className="modern-form">
                <div className="input-row">
                  <div className="field">
                    <label>Employee ID</label>
                    <input
                      name="empid"
                      onChange={handleChange}
                      value={form.empid}
                      disabled={editing}
                      placeholder="e.g. EMP102"
                    />
                  </div>
                  <div className="field">
                    <label>Full Name</label>
                    <input
                      name="empname"
                      onChange={handleChange}
                      value={form.empname}
                      placeholder="First & Last Name"
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Designation</label>
                  <input
                    name="designation"
                    onChange={handleChange}
                    value={form.designation}
                    placeholder="Job Title"
                  />
                </div>

                <div className="field">
                  <label>Department</label>
                  <input
                    name="department"
                    onChange={handleChange}
                    value={form.department}
                    placeholder="e.g. IT, HR, Operations"
                  />
                </div>

                <div className="field">
                  <label>Date Of Joining</label>

                  <input
                    type="date"
                    name="doj"
                    value={form.doj}
                    onChange={handleChange}
                  />
                </div>

                <div className="field">
                  <label>Email Address</label>
                  <input
                    name="email"
                    type="email"
                    onChange={handleChange}
                    value={form.email}
                    placeholder="name@company.com"
                  />
                </div>

                <div className="input-row">
                  <div className="field">
                    <label>System Role Access</label>
                    <select
                      name="role"
                      onChange={handleChange}
                      value={form.role}
                    >
                      <option value="Employee">Employee</option>
                      {/* <option value="HOD">HOD</option> */}
                      <option value="Manager">Manager</option>
                      <option value="HR">HR</option>
                      {/* <option value="GM">GM</option> */}
                      <option value="Director">Director</option>
                      <option value="Admin">Admin</option>
                      <option value="SuperAdmin">SuperAdmin</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Phone Number</label>
                    <input
                      name="phone"
                      onChange={handleChange}
                      value={form.phone}
                      placeholder="Contact Number"
                    />
                  </div>
                </div>

                <label
                  style={{
                    fontSize: "12px",
                    fontWeight: "600",
                    color: "#64748b",
                    marginTop: "10px",
                    display: "block",
                  }}
                >
                  INITIAL LEAVE QUOTA ALLOCATIONS
                </label>
                <div className="leave-stats-inputs">
                  <div className="mini-field">
                    <label>CL</label>
                    <input
                      name="cl"
                      type="number"
                      step="0.5"
                      min="0"
                      onChange={handleChange}
                      value={form.cl}
                    />
                  </div>
                  <div className="mini-field">
                    <label>SL</label>
                    <input
                      name="sl"
                      type="number"
                      step="0.5"
                      min="0"
                      onChange={handleChange}
                      value={form.sl}
                    />
                  </div>
                  <div className="mini-field">
                    <label>LOP</label>
                    <input
                      name="lop"
                      type="number"
                      step="0.5"
                      min="0"
                      onChange={handleChange}
                      value={form.lop}
                    />
                  </div>
                  <div className="mini-field">
                    <label>Balance</label>
                    <input
                      name="balance_leave"
                      type="number"
                      step="0.5"
                      min="0"
                      onChange={handleChange}
                      value={form.balance_leave}
                    />
                  </div>
                </div>

                <div className="field" style={{ marginTop: "15px" }}>
                  <label>
                    Password{" "}
                    {editing && (
                      <small style={{ color: "#94a3b8" }}>
                        (Leave blank to keep same)
                      </small>
                    )}
                  </label>
                  <input
                    name="password"
                    type="password"
                    onChange={handleChange}
                    value={form.password}
                    placeholder="••••••••"
                  />
                </div>
              </div>
            </div>

            <div className="drawer-footer1">
              <button className="drawer-cancel-btn1" onClick={closeFormDrawer}>
                Cancel
              </button>
              <button
                className="drawer-submit-btn1"
                onClick={editing ? handleUpdateEmployee : handleAddEmployee}
              >
                {editing ? "Save Changes" : "Create Account"}
              </button>
            </div>
          </aside>
        </div>

        {/* --- RESET MODAL --- */}
        {showResetModal && (
          <div
            className="modal-overlay"
            onClick={() => setShowResetModal(false)}
          >
            <div
              className="modal-box"
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "white",
                padding: "25px",
                borderRadius: "12px",
                width: "400px",
              }}
            >
              <h3>🔐 Reset Selected Passwords</h3>
              <p style={{ color: "#666", fontSize: "13px" }}>
                This will update password only for selected employees.
              </p>
              <input
                type="password"
                placeholder="New Password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                style={{ width: "100%", marginTop: "10px", padding: "8px" }}
              />
              <input
                type="password"
                placeholder="Confirm Password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                style={{ width: "100%", marginTop: "10px", padding: "8px" }}
              />
              <div style={{ marginTop: "15px", display: "flex", gap: "10px" }}>
                <button
                  onClick={() => setShowResetModal(false)}
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleResetPassword}
                  style={{
                    flex: 1,
                    background: "#ff4d4f",
                    color: "white",
                    border: "none",
                  }}
                >
                  Reset All
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- PROFILE VIEWER MODAL OVERLAY --- */}
        {/* --- MODAL OVERLAY --- */}
        {viewing && details && (
          <div className="details-overlay" onClick={() => setViewing(false)}>
            <div
              className="details-modal modern-profile-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="details-header">
                <div className="header-title">
                  <div className="gm-avatar-glow">
                    {details.employee.empname?.[0]}
                  </div>
                  <div>
                    <h2>{details.employee.empname}</h2>
                    <p className="sub-text">
                      #{details.employee.empid} • {details.employee.role}
                    </p>
                  </div>
                </div>
                <div className="header-actions">
                  <button
                    className="action-btn-hierarchy-modern"
                    onClick={handleDownloadProfile}
                  >
                    ⬇️ Profile
                  </button>
                  <button
                    className="action-btn-hierarchy-modern"
                    onClick={handleDownloadLeaves}
                  >
                    📄 Leaves
                  </button>
                  <button
                    className="close-modal-btn"
                    onClick={() => setViewing(false)}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="modal-scroll-area">
                <div className="modal-grid">
                  <section className="modal-section stats-banner">
                    <div className="stat-pill">
                      <label>Balance</label>
                      <strong>{details.employee.balance_leave} Days</strong>
                    </div>
                    <div className="stat-pill">
                      <label>LOP</label>
                      <strong>{details.employee.lop} Days</strong>
                    </div>
                    <div className="stat-pill">
                      <label>Status</label>

                      <strong>{details.employee.status}</strong>
                    </div>
                  </section>

                  <section className="modal-section basic-info">
                    <div className="modal-section-title">Personnel Details</div>
                    <div className="info-grid-modern">
                      <div className="info-item">
                        <label>Email</label>
                        <p>{details.employee.email}</p>
                      </div>
                      <div className="info-item">
                        <label>Dept</label>
                        <p>{details.employee.department || "General"}</p>
                      </div>
                      <div className="info-item">
                        <label>Designation</label>
                        <p>{details.employee.designation}</p>
                      </div>
                      <div className="info-item">
                        <label>Phone</label>
                        <p>{details.employee.phone || "N/A"}</p>
                      </div>
                      <div className="info-item">
                        <label>Date Of Joining</label>
                        <p>
                          {details.employee.doj
                            ? new Date(details.employee.doj).toLocaleDateString(
                                "en-GB",
                              )
                            : "N/A"}
                        </p>
                      </div>

                      <div className="info-item">
                        <label className="info-label">
                          Backdate Leave Access
                        </label>

                        <div className="switch-container">
                          {/* Label container automatically routes clicks to the inner checkbox */}
                          <label style={{ display: "inline-block" }}>
                            <input
                              type="checkbox"
                              className="switch-input"
                              checked={!!details.employee.allow_backdate}
                              onChange={() => {}} // Controlled input safeguard
                              onClick={async () => {
                                try {
                                  await api.put(
                                    `/admin/toggle-backdate/${details.employee.empid}`,
                                  );

                                  setDetails({
                                    ...details,
                                    employee: {
                                      ...details.employee,
                                      allow_backdate:
                                        !details.employee.allow_backdate,
                                    },
                                  });
                                } catch (err) {
                                  alert(
                                    err.response?.data?.message ||
                                      "Failed to update setting",
                                  );
                                }
                              }}
                            />
                            {/* Visual Track & Handle representation */}
                            <div className="switch-slider" />
                          </label>

                          {/* Modern plain-text status label below */}
                          <span className="switch-status-text">
                            {details.employee.allow_backdate
                              ? "Enabled"
                              : "Disabled"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* LEAVE HISTORY TABLE SECTION */}
          <section className="modal-section history-table-section">
            <div className="modal-section-title" style={{ fontSize: "15px", fontWeight: "700", color: "#1e293b", marginBottom: "16px", borderLeft: "4px solid #4f46e5", paddingLeft: "8px" }}>Leave Log</div>
            {details.leaveHistory.length > 0 ? (
              <div className="modal-table-wrapper" style={{ border: "1px solid #e2e8f0", borderRadius: "10px", overflowX: "auto", background: "#ffffff" }}>
                <table className="history-modern-table" style={{ width: "100%", borderCollapse: "collapse", textAlignt: "left", fontSize: "13px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569" }}>
                      <th style={{ padding: "12px 16px", textAlign: "left" }}>Duration</th>
                      <th style={{ padding: "12px 16px", textAlign: "left" }}>Reason</th>
                      <th style={{ padding: "12px 16px", textAlign: "left" }}>Days</th>
                      <th style={{ padding: "12px 16px", textAlign: "left" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {details.leaveHistory.map((l) => (
                      <tr key={l.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                          <div className="date-stack" style={{ display: "flex", flexDirection: "column", gap: "2px", fontWeight: "500", color: "#334155" }}>
                            <span>{new Date(l.from_date).toLocaleDateString("en-GB")}</span>
                            <small style={{ fontSize: "11px", color: "#94a3b8", textTransform: "lowercase" }}>to</small>
                            <span>{new Date(l.to_date).toLocaleDateString("en-GB")}</span>
                          </div>
                        </td>
                        <td className="reason-cell" style={{ padding: "12px 16px", color: "#475569", maxWidth: "220px" }}>{l.reason}</td>
                        <td style={{ padding: "12px 16px" }}>
                          <strong style={{ color: "#0f172a" }}>{l.days}</strong>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span 
                            className={`status-pill ${l.final_status?.toLowerCase()}`}
                            style={{
                              display: "inline-block", padding: "4px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: "700",
                              background: l.final_status === "Approved" ? "#dcfce7" : l.final_status === "Rejected" || l.final_status === "Cancelled" ? "#fee2e2" : "#fef9c3",
                              color: l.final_status === "Approved" ? "#15803d" : l.final_status === "Rejected" || l.final_status === "Cancelled" ? "#b91c1c" : "#a16207"
                            }}
                          >
                            {l.final_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty-msg" style={{ margin: 0, padding: "20px", textAlign: "center", color: "#94a3b8", background: "#f8fafc", borderRadius: "8px", border: "1px dashed #cbd5e1" }}>No records found.</p>
            )}
          </section>

          {/* TIMELINE TRACKING STEPPERS */}
          <section className="modal-section">
            <div className="modal-section-title" style={{ fontSize: "15px", fontWeight: "700", color: "#1e293b", marginBottom: "16px", borderLeft: "4px solid #4f46e5", paddingLeft: "8px" }}>Timeline</div>

            {details.leaveHistory.map((leave) => {
              const flow = leave.flow || [];
              const logs = leave.approval_logs || [];

              return (
                <div key={leave.id} className="history-stepper-vertical" style={{ marginBottom: "24px", padding: "16px", border: "1px solid #e2e8f0", borderRadius: "12px", background: "#ffffff" }}>
                  <div style={{ marginBottom: "12px", fontWeight: "700", color: "#4f46e5", fontSize: "14px" }}>
                    📅 {new Date(leave.from_date).toLocaleDateString("en-GB")} → {new Date(leave.to_date).toLocaleDateString("en-GB")}
                  </div>

                  <div className="gm-reason-box" style={{ background: "#f8fafc", padding: "12px", borderRadius: "8px", marginBottom: "16px", border: "1px solid #f1f5f9" }}>
                    <label style={{ display: "block", fontSize: "11px", color: "#64748b", fontWeight: "700", textTransform: "uppercase" }}>Request Reason</label>
                    <p style={{ margin: "2px 0 10px 0", fontSize: "13px", color: "#334155" }}>{leave.reason}</p>
                    <label style={{ display: "block", fontSize: "11px", color: "#64748b", fontWeight: "700", textTransform: "uppercase" }}>Duration</label>
                    <p style={{ margin: "2px 0 0 0", fontSize: "13px", fontWeight: "700", color: "#0f172a" }}>{leave.days} Days</p>
                  </div>
                  
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {flow.map((stage, idx) => {
                      const log = logs.find((l) => l.role === stage.role && String(l.user) === String(stage.user));
                      const status = leave.final_status === "Rejected"
                        ? idx < leave.current_level ? "approved" : idx === leave.current_level ? "rejected" : "pending"
                        : leave.final_status === "Approved"
                        ? "approved"
                        : idx < leave.current_level ? "approved" : idx === leave.current_level ? "current" : "pending";

                      const isApproved = status === "approved";
                      const isRejected = status === "rejected";
                      const isCurrent = status === "current";

                      return (
                        <div key={idx} className={`stepper-row ${status}`} style={{ display: "flex", gap: "12px", position: "relative" }}>
                          <div className="stepper-left" style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                            <div 
                              className="stepper-dot" 
                              style={{ 
                                width: "22px", height: "22px", borderRadius: "50%", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "11px", fontWeight: "700",
                                background: isApproved ? "#dcfce7" : isRejected ? "#fee2e2" : isCurrent ? "#dbeafe" : "#f1f5f9",
                                color: isApproved ? "#16a34a" : isRejected ? "#dc2626" : isCurrent ? "#2563eb" : "#94a3b8",
                                border: `1px solid ${isApproved ? "#16a34a" : isRejected ? "#dc2626" : isCurrent ? "#2563eb" : "#cbd5e1"}`
                              }}
                            >
                              {isApproved && "✓"}
                              {isRejected && "✕"}
                              {isCurrent && "⏳"}
                            </div>
                            {idx !== flow.length - 1 && <div className="stepper-line" style={{ width: "2px", flex: 1, background: "#e2e8f0", marginTop: "4px", minHeight: "20px" }} />}
                          </div>

                          <div className="stepper-right" style={{ flex: 1, paddingBottom: idx !== flow.length - 1 ? "12px" : "0" }}>
                            <div className="stepper-head" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "4px", fontSize: "13px" }}>
                              <strong style={{ color: "#334155" }}>{stage.role}</strong>
                              <span className="approver-name" style={{ color: "#64748b", fontWeight: "500" }}>
                                👤 {log?.name || stage.name || "Not Assigned"}
                              </span>
                            </div>

                            {log?.time && (
                              <div className="stepper-time" style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>
                                {new Date(log.time).toLocaleString("en-GB")}
                              </div>
                            )}

                            <div className="stepper-comment" style={{ fontSize: "12px", marginTop: "4px", color: log?.comment ? "#1e293b" : "#94a3b8", fontStyle: log?.comment ? "italic" : "normal" }}>
                              {log?.comment ? `"${log.comment}"` : <span className="no-comment">No remarks provided</span>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Operational Cancellation Information Block Container */}
                  {leave.final_status === "Cancelled" && (
                    <div className="gm-reason-box" style={{ marginTop: "16px", border: "1px solid #fca5a5", background: "#fff5f5", padding: "14px", borderRadius: "10px" }}>
                      <h3 style={{ color: "#dc2626", margin: "0 0 8px 0", fontSize: "14px", fontWeight: "700", display: "flex", alignItems: "center", gap: "6px" }}>
                        ✕ Leave Cancelled
                      </h3>
                      <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#475569" }}>
                        <p style={{ margin: 0 }}><strong>Cancelled By:</strong> {leave.cancelled_by_name || "Unknown"}</p>
                        <p style={{ margin: 0 }}><strong>Reason:</strong> {leave.cancel_remarks || "-"}</p>
                        <p style={{ margin: 0 }}><strong>Cancelled On:</strong> {leave.cancelled_on ? new Date(leave.cancelled_on).toLocaleString("en-GB") : "-"}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      </div>
    </div>
  </div>
)}

        {/* --- EXCEL VALIDATION POPUP --- */}
        {showValidationPopup && (
          <div className="modal-overlay">
            <div
              className="modal-box"
              style={{
                width: "90%",
                maxHeight: "80vh",
                overflow: "auto",
                background: "#fff",
                padding: "20px",
              }}
            >
              <h2>Excel Validation</h2>
              {validationErrors.length > 0 ? (
                <>
                  <h3 style={{ color: "red" }}>Errors Found</h3>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Emp ID</th>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Errors</th>
                      </tr>
                    </thead>
                    <tbody>
                      {validationErrors.map((err, index) => (
                        <tr key={index}>
                          <td>{err.rowNumber}</td>
                          <td>
                            <input
                              value={err.data.empid || ""}
                              onChange={(e) => {
                                const u = [...validationErrors];
                                u[index].data.empid = e.target.value;
                                setValidationErrors(u);
                              }}
                            />
                          </td>
                          <td>
                            <input
                              value={err.data.empname || ""}
                              onChange={(e) => {
                                const u = [...validationErrors];
                                u[index].data.empname = e.target.value;
                                setValidationErrors(u);
                              }}
                            />
                          </td>
                          <td>
                            <input
                              value={err.data.email || ""}
                              onChange={(e) => {
                                const u = [...validationErrors];
                                u[index].data.email = e.target.value;
                                setValidationErrors(u);
                              }}
                            />
                          </td>
                          <td style={{ color: "red" }}>
                            {err.errors.join(", ")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <h3 style={{ color: "green" }}>No Errors Found</h3>
              )}
              <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
                <button onClick={() => setShowValidationPopup(false)}>
                  Cancel
                </button>
                <button onClick={handleBulkUpload}>Save & Upload</button>
              </div>
            </div>
          </div>
        )}
        {/* ================= SYSTEM CONTROLS POPUP ================= */}

        {showControlsPopup && (
          <div
            className="modal-overlay1"
            onClick={() => setShowControlsPopup(false)}
          >
            <div className="modal-box1" onClick={(e) => e.stopPropagation()}>
              {/* Modal Header */}
              <div className="modal-header1">
                <h2>⚙️ System Controls</h2>
                <button
                  className="modal-close-btn1"
                  onClick={() => setShowControlsPopup(false)}
                >
                  ✕
                </button>
              </div>

              <div className="modal-scroll-area1">
                {/* SECTION 1: AUTO LOGOUT TIMING */}
                <section className="control-section1">
                  <label className="field-label1">Auto Logout Time</label>
                  <p className="field-desc1">
                    Specify the maximum inactive session duration for system
                    users.
                  </p>
                  <div className="input-with-addon1">
                    <input
                      type="number"
                      placeholder="e.g. 30"
                      value={autoLogoutTime}
                      onChange={(e) => setAutoLogoutTime(e.target.value)}
                    />
                    <span className="input-addon1">Minutes</span>
                  </div>
                  <button
                    className="primary-action-btn1"
                    onClick={async () => {
                      try {
                        await api.put("/admin/logout-time", {
                          auto_logout_minutes: Number(autoLogoutTime),
                        });

                        alert("Auto logout timing updated");
                        fetchSettings();
                      } catch (err) {
                        alert("Failed to update setting");
                      }
                    }}
                  >
                    💾 Save Logout Timing
                  </button>
                </section>

                <div className="setting-row">
                  <label>Backdate Auto Disable (Hours)</label>

                  <input
                    type="number"
                    min="1"
                    value={backdateHours}
                    onChange={(e) => setBackdateHours(e.target.value)}
                    className="form-control"
                  />

                  <small style={{ color: "#64748b" }}>
                    Automatically disables employee backdate leave access after
                    specified hours.
                  </small>
                </div>
                <button
                  className="primary-action-btn1"
                  onClick={async () => {
                    try {
                      await api.put("/admin/backdate-settings", {
                        backdate_auto_disable_hours: Number(backdateHours),
                      });

                      alert("Backdate auto disable hours updated");
                      fetchSettings();
                    } catch (err) {
                      alert(
                        err.response?.data?.message ||
                          "Failed to update setting",
                      );
                    }
                  }}
                >
                  💾 Save Backdate Timing
                </button>
                {/* SECTION 2: MAIL SERVICE CONFIGURATION */}
                {currentUser?.role === "SuperAdmin" && (
                  <section className="control-section1 row-layout1">
                    <div>
                      <label
                        className="field-label1"
                        style={{ marginBottom: "2px" }}
                      >
                        System Mail Service
                      </label>
                      <p className="field-desc1" style={{ marginBottom: 0 }}>
                        Toggle global automatic notification routing engine
                        emails.
                      </p>
                    </div>
                    <div className="mail-toggle-wrapper1">
                      <button
                        onClick={toggleMailService}
                        className={`modern-toggle-switch1 ${mailEnabled ? "enabled" : "disabled"}`}
                        aria-label="Toggle Mail Service"
                      >
                        <div className="modern-toggle-dot1" />
                      </button>
                      <span
                        className={`modern-toggle-text1 ${mailEnabled ? "active" : ""}`}
                      >
                        {mailEnabled ? "Active" : "Disabled"}
                      </span>
                    </div>
                  </section>
                )}

                {/* SECTION 2A: TAGGED USER CANCEL CONTROL */}
                <section className="control-section1 row-layout1">
                  <div>
                    <label
                      className="field-label1"
                      style={{ marginBottom: "2px" }}
                    >
                      Tagged User Leave Cancellation
                    </label>

                    <p className="field-desc1" style={{ marginBottom: 0 }}>
                      Allow tagged users to cancel approved leave requests.
                    </p>
                  </div>

                  <div className="mail-toggle-wrapper1">
                    <button
                      onClick={toggleTaggedCancel}
                      className={`modern-toggle-switch1 ${
                        taggedCancelEnabled ? "enabled" : "disabled"
                      }`}
                    >
                      <div className="modern-toggle-dot1" />
                    </button>

                    <span
                      className={`modern-toggle-text1 ${
                        taggedCancelEnabled ? "active" : ""
                      }`}
                    >
                      {taggedCancelEnabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                </section>

                {/* SECTION 3: FORCE LOGOUT WORKFLOW */}
                <section
                  className="control-section1"
                  style={{ borderBottom: "none" }}
                >
                  <label className="field-label1">Force Logout Session</label>
                  <p className="field-desc1">
                    Instantly terminate and clear active web tokens for a
                    specific staff account.
                  </p>

                  <div className="search-input-wrapper1">
                    <span className="search-field-icon1">🔍</span>
                    <input
                      type="text"
                      placeholder="Search Employee Name or ID..."
                      value={forceLogoutSearch}
                      onChange={(e) => {
                        setForceLogoutSearch(e.target.value);
                        setShowLogoutDropdown(true);
                      }}
                    />

                    {/* FLOATING DROPDOWN SEARCH RESULTS */}
                    {showLogoutDropdown && forceLogoutSearch && (
                      <div className="floating-search-results1">
                        {employees
                          .filter(
                            (emp) =>
                              emp.empname
                                ?.toLowerCase()
                                .includes(forceLogoutSearch.toLowerCase()) ||
                              String(emp.empid)
                                .toLowerCase()
                                .includes(forceLogoutSearch.toLowerCase()),
                          )
                          .slice(0, 5)
                          .map((emp) => (
                            <div
                              className="search-result-item1"
                              key={emp.empid}
                              onClick={() => {
                                setForceLogoutEmpid(emp.empid);
                                setForceLogoutSearch(
                                  `${emp.empname} (#${emp.empid})`,
                                );
                                setShowLogoutDropdown(false);
                              }}
                            >
                              <div className="item-avatar-mini1">
                                {emp.empname?.[0]}
                              </div>
                              <div className="item-metadata1">
                                <strong>{emp.empname}</strong>
                                <span>
                                  #{emp.empid} • {emp.role}
                                </span>
                              </div>
                            </div>
                          ))}
                        {employees.filter(
                          (emp) =>
                            emp.empname
                              ?.toLowerCase()
                              .includes(forceLogoutSearch.toLowerCase()) ||
                            String(emp.empid)
                              .toLowerCase()
                              .includes(forceLogoutSearch.toLowerCase()),
                        ).length === 0 && (
                          <div className="dropdown-empty-state1">
                            No staff records found
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    className="danger-action-btn1"
                    onClick={async () => {
                      if (!forceLogoutEmpid) {
                        return alert(
                          "Please select an employee from the dropdown list first.",
                        );
                      }
                      try {
                        await api.post("/auth/force-logout", {
                          empid: forceLogoutEmpid,
                        });
                        alert("Employee logged out successfully");
                        setForceLogoutEmpid("");
                        setForceLogoutSearch("");
                      } catch (err) {
                        alert(
                          err.response?.data?.message || "Force logout failed",
                        );
                      }
                    }}
                  >
                    🚪 Force Logout Account
                  </button>
                </section>
              </div>

              {/* Modal Footer actions */}
              <div className="modal-footer1">
                <button
                  className="secondary-cancel-btn1"
                  onClick={() => setShowControlsPopup(false)}
                >
                  Close Configuration
                </button>
              </div>
            </div>
          </div>
        )}
        {showMasterPopup && (
          <div
            className="master-mgmt-overlay"
            onClick={() => setShowMasterPopup(false)}
          >
            <div
              className="master-mgmt-box"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="master-mgmt-header">
                <h2>Manage Locations And Projects</h2>
                <button
                  className="master-mgmt-close-btn"
                  onClick={() => setShowMasterPopup(false)}
                >
                  ✕
                </button>
              </div>

              {/* Modal Body Content */}
              <div className="master-mgmt-scroll-area">
                <p className="master-mgmt-intro-text">
                  Configure corporate structural properties dynamically for
                  employee directory metrics.
                </p>

                {/* SECTION 1: LOCATION INFRASTRUCTURE */}
                <section className="master-mgmt-card-section">
                  <div className="master-mgmt-title-block">
                    <span className="master-mgmt-avatar-icon master-mgmt-location-icon">
                      📍
                    </span>
                    <div>
                      <h3>Operational Locations</h3>
                      <p>
                        Register and manage regional branch offices or job
                        sites.
                      </p>
                    </div>
                  </div>

                  {/* ADD LOCATION (Stacked for Maximum Input Width) */}
                  <div className="master-mgmt-stacked-form-group">
                    <input
                      type="text"
                      className="master-mgmt-field-input"
                      placeholder="Enter Location Name (e.g., Bengaluru)"
                      value={newLocation}
                      onChange={(e) => setNewLocation(e.target.value)}
                    />
                    <button
                      className="master-mgmt-submit-btn master-mgmt-btn-location"
                      onClick={async () => {
                        if (!newLocation.trim()) {
                          return alert("Enter location name");
                        }
                        try {
                          await api.post("/master/locations", {
                            location_name: newLocation,
                          });
                          alert("Location added successfully");
                          setNewLocation("");
                          fetchLocations();
                        } catch (err) {
                          alert(
                            err.response?.data?.message ||
                              "Failed to add location",
                          );
                        }
                      }}
                    >
                      ➕ Add Location
                    </button>
                  </div>

                  {/* LOCATION LIST */}
                  <div className="master-mgmt-list-container">
                    {locations.map((loc) => (
                      <div key={loc.id} className="master-mgmt-list-item">
                        <span className="master-mgmt-item-name">
                          {loc.location_name}
                        </span>
                        <div className="master-mgmt-item-actions">
                          <button
                            className="master-mgmt-btn-edit master-mgmt-text-location"
                            onClick={async () => {
                              const updated = prompt(
                                "Edit Location",
                                loc.location_name,
                              );
                              if (!updated) return;
                              try {
                                await api.put(`/master/locations/${loc.id}`, {
                                  location_name: updated,
                                });
                                alert("Location updated");
                                fetchLocations();
                              } catch (err) {
                                alert("Update failed");
                              }
                            }}
                          >
                            ✏️ Edit
                          </button>
                          <button
                            className="master-mgmt-btn-delete"
                            onClick={async () => {
                              const confirmDelete = window.confirm(
                                "Delete this location?",
                              );
                              if (!confirmDelete) return;
                              try {
                                await api.delete(`/master/locations/${loc.id}`);
                                alert("Location deleted");
                                fetchLocations();
                              } catch (err) {
                                alert("Delete failed");
                              }
                            }}
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* SECTION 2: PROJECT MANAGEMENT */}
                <section
                  className="master-mgmt-card-section"
                  style={{ borderBottom: "none", marginBottom: 0 }}
                >
                  <div className="master-mgmt-title-block">
                    <span className="master-mgmt-avatar-icon master-mgmt-project-icon">
                      📁
                    </span>
                    <div>
                      <h3>Corporate Projects</h3>
                      <p>
                        Provision tracking configurations for deployment
                        workflows.
                      </p>
                    </div>
                  </div>

                  {/* ADD PROJECT (Stacked for Maximum Input Width) */}
                  <div className="master-mgmt-stacked-form-group">
                    <input
                      type="text"
                      className="master-mgmt-field-input"
                      placeholder="Enter Project Name (e.g., CBA Project)"
                      value={newProject}
                      onChange={(e) => setNewProject(e.target.value)}
                    />
                    <button
                      className="master-mgmt-submit-btn master-mgmt-btn-project"
                      onClick={async () => {
                        if (!newProject.trim()) {
                          return alert("Enter project name");
                        }
                        try {
                          await api.post("/master/projects", {
                            project_name: newProject,
                          });
                          alert("Project added successfully");
                          setNewProject("");
                          fetchProjects();
                        } catch (err) {
                          alert(
                            err.response?.data?.message ||
                              "Failed to add project",
                          );
                        }
                      }}
                    >
                      ➕ Add Project
                    </button>
                  </div>

                  {/* PROJECT LIST */}
                  <div className="master-mgmt-list-container">
                    {projects.map((proj) => (
                      <div key={proj.id} className="master-mgmt-list-item">
                        <span className="master-mgmt-item-name">
                          {proj.project_name}
                        </span>
                        <div className="master-mgmt-item-actions">
                          <button
                            className="master-mgmt-btn-edit master-mgmt-text-project"
                            onClick={async () => {
                              const updated = prompt(
                                "Edit Project",
                                proj.project_name,
                              );
                              if (!updated) return;
                              try {
                                await api.put(`/master/projects/${proj.id}`, {
                                  project_name: updated,
                                });
                                alert("Project updated");
                                fetchProjects();
                              } catch (err) {
                                alert("Update failed");
                              }
                            }}
                          >
                            ✏️ Edit
                          </button>
                          <button
                            className="master-mgmt-btn-delete"
                            onClick={async () => {
                              const confirmDelete = window.confirm(
                                "Delete this project?",
                              );
                              if (!confirmDelete) return;
                              try {
                                await api.delete(`/master/projects/${proj.id}`);
                                alert("Project deleted");
                                fetchProjects();
                              } catch (err) {
                                alert("Delete failed");
                              }
                            }}
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Modal Footer Actions */}
              <div className="master-mgmt-footer">
                <button
                  className="master-mgmt-cancel-btn"
                  onClick={() => setShowMasterPopup(false)}
                >
                  Close Management
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
