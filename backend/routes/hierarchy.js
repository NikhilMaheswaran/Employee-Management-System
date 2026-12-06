const express = require("express");
const db = require("../db");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

/* ================= SAVE HIERARCHY (ROLES ONLY) ================= */
router.post("/save", verifyToken, (req, res) => {
  const { empid, flow } = req.body;

  if (!empid || !flow) {
    return res.status(400).json({ message: "Missing data" });
  }

  try {
    // ✅ Ensure only roles stored (no user here)
    const cleanedFlow = flow.map(l => ({
      role: l.role,
      user: null // reset user on hierarchy change
    }));

    db.query(
      "UPDATE employees SET approval_flow=?, is_custom_hierarchy=1 WHERE empid=?",
      [JSON.stringify(cleanedFlow), empid],
      (err) => {
        if (err) {
          console.error("❌ SAVE ERROR:", err);
          return res.status(500).json({ message: "Save failed" });
        }

        res.json({ message: "Hierarchy saved successfully" });
      }
    );
  } catch (err) {
    console.error("❌ JSON ERROR:", err);
    res.status(500).json({ message: "Invalid flow format" });
  }
});

/* ================= SAVE APPROVERS (IMPORTANT 🔥) ================= */
router.post("/save-approvers", verifyToken, (req, res) => {
  const { empid, approvers } = req.body;

  if (!empid || !approvers) {
    return res.status(400).json({ message: "Missing data" });
  }

  db.query(
    "SELECT approval_flow FROM employees WHERE empid=?",
    [empid],
    (err, rows) => {
      if (err || !rows.length) {
        return res.status(404).json({ message: "Employee not found" });
      }

      let flow = [];

      try {
        flow = typeof rows[0].approval_flow === "string"
          ? JSON.parse(rows[0].approval_flow || "[]")
          : rows[0].approval_flow || [];
      } catch (e) {
        console.error("❌ PARSE ERROR:", e);
        return res.status(500).json({ message: "Invalid JSON in DB" });
      }

      // ✅ UPDATE USERS BASED ON INDEX
      const updatedFlow = flow.map((lvl, index) => ({
        role: lvl.role,
        user: approvers[index] || null
      }));

      db.query(
        "UPDATE employees SET approval_flow=? WHERE empid=?",
        [JSON.stringify(updatedFlow), empid],
        (err) => {
          if (err) {
            console.error("❌ UPDATE ERROR:", err);
            return res.status(500).json({ message: "Save failed" });
          }

          res.json({ message: "Approvers saved successfully ✅" });
        }
      );
    }
  );
});

/* ================= GET HIERARCHY ================= */
router.get("/:empid", verifyToken, (req, res) => {
  const empid = req.params.empid;

  db.query(
    "SELECT approval_flow, is_custom_hierarchy FROM employees WHERE empid=?",
    [empid],
    (err, rows) => {
      if (err || rows.length === 0) {
        return res.status(404).json({ message: "Employee not found" });
      }

      let flow = [];

      try {
        flow = typeof rows[0].approval_flow === "string"
          ? JSON.parse(rows[0].approval_flow || "[]")
          : rows[0].approval_flow || [];
      } catch {
        flow = [];
      }

      res.json({
        approval_flow: flow,
        is_custom_hierarchy: rows[0].is_custom_hierarchy
      });
    }
  );
});

/* ================= DISABLE CUSTOM ================= */
router.post("/disable", verifyToken, (req, res) => {
  const { empid } = req.body;

  db.query(
    "UPDATE employees SET is_custom_hierarchy=0, approval_flow=NULL WHERE empid=?",
    [empid],
    (err) => {
      if (err) {
        console.error("❌ DISABLE ERROR:", err);
        return res.status(500).json({ message: "Failed" });
      }

      res.json({ message: "Custom hierarchy disabled" });
    }
  );
});

/* ================= ENABLE CUSTOM ================= */
router.post("/enable", verifyToken, (req, res) => {
  const { empid } = req.body;

  db.query(
    "UPDATE employees SET is_custom_hierarchy=1 WHERE empid=?",
    [empid],
    (err) => {
      if (err) {
        console.error("❌ ENABLE ERROR:", err);
        return res.status(500).json({ message: "Enable failed" });
      }

      res.json({ message: "Custom hierarchy enabled" });
    }
  );
});

/* ================= GET EMPLOYEES BY ROLE ================= */
router.get("/roles/:role", verifyToken, (req, res) => {
  const role = req.params.role;

  db.query(
    `
    SELECT empid, empname, role, designation
    FROM employees
    WHERE 
      (LOWER(role) = LOWER(?) OR LOWER(designation) = LOWER(?))
      AND status = 'Active'
    `,
    [role, role],
    (err, rows) => {
      if (err) {
        console.error("❌ ROLE FETCH ERROR:", err);
        return res.status(500).json({ message: "DB error" });
      }

      res.json(rows);
    }
  );
});

/* ================= BULK SAVE HIERARCHY ================= */
router.post("/bulk-save", verifyToken, async (req, res) => {
  try {
    const { empids, flow } = req.body;

    // ✅ Validation
    if (!Array.isArray(empids) || empids.length === 0) {
      return res.status(400).json({
        message: "No employees selected",
      });
    }

    if (!Array.isArray(flow) || flow.length === 0) {
      return res.status(400).json({
        message: "Approval flow required",
      });
    }

    // ✅ Convert flow to JSON
    const flowJson = JSON.stringify(flow);

    // ✅ Bulk update
    db.query(
      `
      UPDATE employees
      SET approval_flow = ?
      WHERE empid IN (?)
      `,
      [flowJson, empids],
      (err, result) => {
        if (err) {
          console.error("Bulk hierarchy error:", err);

          return res.status(500).json({
            message: "Bulk hierarchy save failed",
          });
        }

        res.json({
          message: `Hierarchy updated for ${result.affectedRows} employees`,
        });
      }
    );

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Server error",
    });
  }
});

module.exports = router;