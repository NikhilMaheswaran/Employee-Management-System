require("dotenv").config(); // MUST be first

const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();

/* ==================================================
   CORS CONFIGURATION
================================================== */
const allowedOrigins = [
  process.env.FRONTEND_URL,
  process.env.LOCAL_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

/* ==================================================
   PREVENT CACHING (FIX 304 ISSUES)
================================================== */
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

/* ==================================================
   MIDDLEWARE
================================================== */
app.use(express.json());

/* ==================================================
   IMPORT ROUTES
================================================== */
const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const hierarchyRoutes = require("./routes/hierarchy");
const leaveCustomRoutes = require("./routes/leaveCustom"); // Unified Leave Logic
const masterDataRoutes = require("./routes/masterData");

/* ==================================================
   REGISTER ROUTES — ALL UNDER /api ✅
================================================== */
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/hierarchy", hierarchyRoutes);
app.use("/api/master", masterDataRoutes);
app.use("/api/monitor", require("./routes/monitor"));

/** * 🔥 Legacy /api/leave removed.
 * All leave operations (Apply, Pending, Approve, History)
 * now run through the Custom Hierarchy logic.
 */
app.use("/api/leave-custom", leaveCustomRoutes);

/* ==================================================
   HEALTH CHECK
================================================== */
app.get("/", (req, res) => {
  res.send("Custom Hierarchy Backend is running");
});

app.get("/api/test-db", (req, res) => {
  db.query("SELECT 1", (err) => {
    if (err) return res.status(500).send("DB error");
    res.send("Database connection OK");
  });
});

/* ==================================================
   GLOBAL ERROR HANDLER
================================================== */
app.use((err, req, res, next) => {
  console.error("🔥 Server Error:", err);
  res.status(500).json({ message: "Internal Server Error" });
});
/* =====================================
   BACKDATE AUTO DISABLE SCHEDULER
===================================== */
setInterval(() => {
  console.log("Scheduler running...");
  db.query(
    `
    UPDATE employees e
    JOIN app_settings s ON s.id = 1
    SET
      e.allow_backdate = 0,
      e.backdate_enabled_at = NULL
    WHERE
      e.allow_backdate = 1
      AND e.backdate_enabled_at IS NOT NULL
      AND TIMESTAMPDIFF(
            HOUR,
            e.backdate_enabled_at,
            NOW()
          ) >= s.backdate_auto_disable_hours
    `,
    (err, result) => {
      if (err) {
        console.error("Backdate auto disable error:", err);
      } else if (result.affectedRows > 0) {
        console.log("Affected Rows:",result.affectedRows);
        console.log(
          `✅ Auto-disabled backdate for ${result.affectedRows} employees`
        );
      }
    }
  );
}, 300000); // Every 5 minutes
/* ==================================================
   START SERVER
================================================== */
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`⚙️  Mode: Strict Custom Hierarchy Only`);
});
