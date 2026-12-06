const express = require("express");
const db = require("../db");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

/* ================= GET LOCATIONS ================= */
router.get("/locations", verifyToken, (req, res) => {
  db.query(
    "SELECT * FROM locations ORDER BY location_name ASC",
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          message: "Failed to fetch locations",
        });
      }

      res.json(rows);
    },
  );
});

/* ================= ADD LOCATION ================= */
router.post("/locations", verifyToken, (req, res) => {
  const { location_name } = req.body;

  db.query(
    "INSERT INTO locations (location_name) VALUES (?)",
    [location_name],
    (err) => {
      if (err) {
        return res.status(500).json({
          message: "Failed to add location",
        });
      }

      res.json({
        message: "Location added successfully",
      });
    },
  );
});

/* ================= GET PROJECTS ================= */
router.get("/projects", verifyToken, (req, res) => {
  db.query("SELECT * FROM projects ORDER BY project_name ASC", (err, rows) => {
    if (err) {
      return res.status(500).json({
        message: "Failed to fetch projects",
      });
    }

    res.json(rows);
  });
});

/* ================= ADD PROJECT ================= */
router.post("/projects", verifyToken, (req, res) => {
  const { project_name } = req.body;

  db.query(
    "INSERT INTO projects (project_name) VALUES (?)",
    [project_name],
    (err) => {
      if (err) {
        return res.status(500).json({
          message: "Failed to add project",
        });
      }

      res.json({
        message: "Project added successfully",
      });
    },
  );
});
/* ================= UPDATE LOCATION ================= */
router.put("/locations/:id", verifyToken, (req, res) => {
  const { location_name } = req.body;

  db.query(
    "UPDATE locations SET location_name=? WHERE id=?",
    [location_name, req.params.id],
    (err) => {
      if (err) {
        console.error(err);

        return res.status(500).json({
          message: "Failed to update location",
        });
      }

      res.json({
        message: "Location updated successfully",
      });
    },
  );
});

/* ================= DELETE LOCATION ================= */
router.delete("/locations/:id", verifyToken, (req, res) => {
  db.query("DELETE FROM locations WHERE id=?", [req.params.id], (err) => {
    if (err) {
      console.error(err);

      return res.status(500).json({
        message: "Failed to delete location",
      });
    }

    res.json({
      message: "Location deleted successfully",
    });
  });
});

/* ================= UPDATE PROJECT ================= */
router.put("/projects/:id", verifyToken, (req, res) => {
  const { project_name } = req.body;

  db.query(
    "UPDATE projects SET project_name=? WHERE id=?",
    [project_name, req.params.id],
    (err) => {
      if (err) {
        console.error(err);

        return res.status(500).json({
          message: "Failed to update project",
        });
      }

      res.json({
        message: "Project updated successfully",
      });
    },
  );
});

/* ================= DELETE PROJECT ================= */
router.delete("/projects/:id", verifyToken, (req, res) => {
  db.query("DELETE FROM projects WHERE id=?", [req.params.id], (err) => {
    if (err) {
      console.error(err);

      return res.status(500).json({
        message: "Failed to delete project",
      });
    }

    res.json({
      message: "Project deleted successfully",
    });
  });
});

module.exports = router;
