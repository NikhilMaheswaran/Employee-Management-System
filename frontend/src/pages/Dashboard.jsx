import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";

export default function Dashboard() {
  const user = JSON.parse(localStorage.getItem("user") || "null");
  
  // Role check variable helper
  const isAdminUser = user?.role === "Admin" || user?.role === "SuperAdmin";

  return (
    <div className="dashboard-wrapper">
      <Navbar />
      
      <main className="dashboard-content">
        <header className="dashboard-header">
          <div className="welcome-message">
            <h1>Welcome back, {user?.empname || "Employee"}</h1>
            <p>Your personal leave management hub is up to date.</p>
          </div>
          <div className="header-date">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </div>
        </header>
        
        <div className="bento-grid">
          {/* Profile Bento Card */}
          <section className="bento-card profile-main">
            <div className="avatar-large">
              {user?.empname?.charAt(0).toUpperCase()}
            </div>
            <div className="profile-info">
              <h2>{user?.empname}</h2>
              
              <p>Employee ID: {user?.empid}</p>
              <p>Designation: {user?.designation || "Team Member"}</p>
            </div>
          </section>

          {/* Conditional Layout Routing based on Admin Privileges */}
          {isAdminUser ? (
            <section className="bento-card profile-main admin-console-card">
              <div className="card-icon" style={{ fontSize: "2rem", marginBottom: "8px" }}>🛠️</div>
              <h2>Administration Console</h2>
              <p>Manage employee records, organizational workflows, hierarchical approval sequences, and high-level portal configurations.</p>
              <Link className="primary-link" to="/admin" style={{ marginTop: "16px", display: "inline-block" }}>
                Open Admin Panel →
              </Link>
              <Link className="primary-link" to="/system-monitoring" style={{ marginTop: "16px", display: "inline-block" }}>
                logs→
              </Link> 
            </section>
          ) : (
            <>
              {/* Action Card */}
              <section className="bento-card action-card">
                <div className="card-icon">📄</div>
                <h3>Quick Apply</h3>
                <p>Need time off? Submit your request in seconds.</p>
                <Link className="primary-link" to="/leave">
                  Request New Leave
                </Link>
              </section>

              {/* Quick Stats */}
              <section className="bento-card stats-card green">
                <span className="stat-label">CL Balance</span>
                <span className="stat-value">{user?.balance_leave || 0}</span>
              </section>

              <section className="bento-card stats-card blue">
                <span className="stat-label">Loss of Pay Days</span>
                <span className="stat-value">{user?.lop || 0}</span>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}