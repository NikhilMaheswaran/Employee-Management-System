const express = require("express");
const db = require("../db");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/online-users", verifyToken, (req, res) => {
  db.query(
    `SELECT
      empid,
      empname,
      designation,
      role,
      login_time,
      last_activity,
      ip_address,
      browser,
      TIMESTAMPDIFF(MINUTE, last_activity, NOW()) AS idle_minutes
     FROM user_sessions
     WHERE status='Online'
     ORDER BY last_activity DESC`,
    (err, rows) => {
      if (err) {
        return res.status(500).json({ message: "Database error" });
      }

      const users = rows.map(user => ({
        ...user,
        liveStatus: user.idle_minutes >= 5 ? "Idle" : "Online",
      }));

      res.json(users);
    }
  );
});

module.exports = router;