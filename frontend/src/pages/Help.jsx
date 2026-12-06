import Navbar from "../components/Navbar";


export default function Help() {
  return (
    <div className="help-page">
      <Navbar />

      <div className="help-container">
        <header className="help-header">
          <h1>📘 Help Center</h1>
          <p>Everything you need to know about the Leave Management System</p>
        </header>

        <div className="help-grid">
          {/* SECTION 1 */}
          <div className="help-section">
            <h2>📝 Apply Leave</h2>
            <ol>
              <li>Go to <b>Apply</b> page</li>
              <li>Select From Date and To Date</li>
              <li>Enter Reason</li>
              <li>Submit request</li>
            </ol>
          </div>

          {/* SECTION 2 */}
          <div className="help-section">
            <h2>🔁 Approval Flow</h2>
            <p>Your leave goes through multiple approval stages:</p>
            <ul>
              <li>Manager</li>
              <li>HOD</li>
              <li>HR</li>
              <li>GM / Director</li>
            </ul>
          </div>

          {/* SECTION 3 */}
          <div className="help-section">
            <h2>📊 Leave Rules</h2>
            <ul>
              <li>Balance leave used first</li>
              <li>Extra days → LOP</li>
              <li>Sunday counted only if between leave days</li>
            </ul>
          </div>

          {/* SECTION 4 */}
          <div className="help-section">
            <h2>📧 Notifications</h2>
            <ul>
              <li>Email sent to each approver</li>
              <li>Shows full leave details</li>
              <li>Includes approval history</li>
            </ul>
          </div>

          {/* SECTION 5 */}
          <div className="help-section">
            <h2>⚙️ Admin Features</h2>
            <ul>
              <li>Add / Edit Employees</li>
              <li>Set Approval Hierarchy</li>
              <li>Download Reports</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}