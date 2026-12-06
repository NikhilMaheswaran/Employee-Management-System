const db = require("../db");

const updateSession = (req, res, next) => {
  if (!req.user || !req.user.session_id) {
    return next();
  }

  db.query(
    `UPDATE user_sessions
     SET last_activity = NOW()
     WHERE session_id = ? AND status='Online'`,
    [req.user.session_id],
    (err) => {
      if (err) {
        console.error("Session update error:", err);
      }
      next();
    }
  );
};

module.exports = updateSession;