const jwt = require("jsonwebtoken");
const db = require("../db");

/* ================= VERIFY TOKEN ================= */
exports.verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "No token provided" });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token" });
    }

    db.query(
      "SELECT empid, role, session_version FROM employees WHERE empid = ?",
      [decoded.empid],
      (err, rows) => {
        if (err || rows.length === 0) {
          return res.status(403).json({ message: "User not found" });
        }

        // Session validation
        if (rows[0].session_version !== decoded.session_version) {
          return res.status(401).json({
            message: "Session expired. Please login again.",
          });
        }

        req.user = rows[0];
        req.empid = rows[0].empid;

        next();
      },
    );
  });
};

/* ================= VERIFY ROLE ================= */
exports.verifyRole = (requiredRole) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    if (req.user.role !== requiredRole) {
      return res.status(403).json({ message: "Access denied" });
    }

    next();
  };
};
