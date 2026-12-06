import { useEffect, useState } from "react";
import axios from "axios";

const SystemMonitoring = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  const fetchOnlineUsers = async () => {
    try {
      const token = localStorage.getItem("token");

      const API_URL = import.meta.env.VITE_API_URL;

      const res = await axios.get(`${API_URL}/monitor/online-users`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setUsers(res.data);
      setLastRefreshed(new Date());
    } catch (err) {
      console.error("Failed to fetch online users:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOnlineUsers();
    const interval = setInterval(fetchOnlineUsers, 10000);
    return () => clearInterval(interval);
  }, []);

  const filteredUsers = users.filter(
    (u) =>
      u.empname?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.empid?.toString().includes(searchTerm) ||
      u.role?.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const activeCount = users.filter((u) => u.liveStatus === "Online").length;
  const idleCount = users.length - activeCount;

  return (
    <div className="sys-container">
      <div className="sys-wrapper">
        {/* Page Header */}
        <header className="sys-header">
          <div>
            <h1 className="sys-title">System Monitoring</h1>
            <p className="sys-subtitle">
              Real-time user session tracking and active oversight
            </p>
          </div>

          <div className="sys-header-actions">
            <span className="sys-last-updated">
              Updated{" "}
              {lastRefreshed.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
            <button
              onClick={fetchOnlineUsers}
              className={`sys-refresh-btn ${loading ? "is-loading" : ""}`}
            >
              <svg
                className="sys-icon-spin"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2" />
              </svg>
              Refresh
            </button>
          </div>
        </header>

        {/* Stats Grid */}
        <section className="sys-stats-grid">
          <div className="sys-stat-card">
            <span className="sys-stat-label">Total Sessions</span>
            <span className="sys-stat-value">{users.length}</span>
          </div>

          <div className="sys-stat-card">
            <span className="sys-stat-label">Online</span>
            <span className="sys-stat-value sys-text-emerald">
              {activeCount}
            </span>
          </div>

          <div className="sys-stat-card">
            <span className="sys-stat-label">Idle</span>
            <span className="sys-stat-value sys-text-amber">{idleCount}</span>
          </div>
        </section>

        {/* Main Table Card */}
        <main className="sys-card">
          {/* Card Header & Controls */}
          <div className="sys-card-header">
            <div className="sys-card-title">
              <span className="sys-pulse-indicator"></span>
              <h2>Currently Online Users</h2>
            </div>

            <div className="sys-search-wrapper">
              <svg
                className="sys-search-icon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                placeholder="Search name, ID, or role..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="sys-search-input"
              />
            </div>
          </div>

          {/* Data Table */}
          <div className="sys-table-container">
            <table className="sys-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Login Time</th>
                  <th>Last Activity</th>
                  <th>IP Address</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="sys-empty-cell">
                      Fetching live sessions...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="sys-empty-cell">
                      No active sessions found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isOnline = u.liveStatus === "Online";

                    return (
                      <tr key={u.empid}>
                        {/* Employee Name & ID */}
                        <td>
                          <div className="sys-user-info">
                            <span className="sys-user-name">{u.empname}</span>
                            <span className="sys-user-id">#{u.empid}</span>
                          </div>
                        </td>

                        {/* Role Tag */}
                        <td>
                          <span className="sys-role-badge">{u.role}</span>
                        </td>

                        {/* Live Status Badge */}
                        <td>
                          <span
                            className={`sys-status-badge ${isOnline ? "is-online" : "is-idle"}`}
                          >
                            <span className="sys-status-dot"></span>
                            {isOnline ? "Online" : "Idle"}
                          </span>
                        </td>

                        {/* Login Time */}
                        <td className="sys-time-cell">
                          {new Date(u.login_time).toLocaleString(undefined, {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>

                        {/* Last Activity */}
                        <td className="sys-time-cell">
                          {new Date(u.last_activity).toLocaleString(undefined, {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>

                        {/* IP Address */}
                        <td className="sys-ip-cell">
                          <code>{u.ip_address}</code>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </main>
      </div>
    </div>
  );
};

export default SystemMonitoring;
