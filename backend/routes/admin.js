const express = require("express");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const db = require("../db");
const { verifyToken } = require("../middleware/authMiddleware");
const ExcelJS = require("exceljs");
const { sendMail } = require("../utils/mailer");

const router = express.Router();

/* ================= HELPER: GENERATE 8-DIGIT PASSWORD ================= */
const generateTempPassword = () => {
  return String(crypto.randomInt(10000000, 100000000));
};

/* ================= WELCOME EMPLOYEE MAIL ================= */
const sendWelcomeEmployeeMail = async (email, empid, plainPassword) => {
  if (!email) return;

  const subject = "Welcome to Om Sai Intex Pvt. Ltd. - EMS Portal Login Details";
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
      <p>Dear New Joiners,</p>

      <p>Welcome to <b>Om Sai Intex Pvt. Ltd.</b>!</p>

      <p>Please find below the link to our Employee Management System (EMS) / Leave Portal.</p>

      <p><b>Portal Link:</b> <a href="https://ems.omsaiintex.co.in/">https://ems.omsaiintex.co.in/</a></p>

      <p><b>Login Details:</b></p>
      <ul>
        <li><b>Login ID:</b> ${empid}</li>
        <li><b>Your Password:</b> ${plainPassword}</li>
      </ul>

      <p>You can change your password after logging in. Please ensure that your new password is 8 digits.</p>

      <p>Kindly log in to the portal and use it to apply for leave and track your leave requests.</p>

      <p>For any login-related issues or assistance, please contact the HR Department.</p>

      <p>
        Regards,<br/>
        <b>HR Department</b><br/>
        Om Sai Intex Pvt. Ltd.
      </p>
    </div>
  `;

  try {
    await sendMail(email, subject, html);
    console.log(`✅ Welcome email sent to ${email} (${empid})`);
  } catch (err) {
    console.error(`❌ Welcome mail failed for ${email}:`, err);
  }
};

/* ================= SUPERADMIN MAIL ================= */

const sendSuperAdminMail = async (subject, html) => {
  try {
    db.query(
      `
      SELECT email
      FROM employees
      WHERE role='SuperAdmin'
      AND status='Active'
      `,
      async (err, rows) => {
        if (err) {
          console.error("SuperAdmin mail fetch error:", err);
          return;
        }

        if (!rows.length) return;

        const emails = rows.map((r) => r.email).filter(Boolean);

        if (!emails.length) return;

        await sendMail(emails.join(","), subject, html);

        console.log("✅ SuperAdmin notification sent");
      },
    );
  } catch (err) {
    console.error("Mail sending error:", err);
  }
};

/* ================= ROLE PRIORITY SYSTEM ================= */
const roleHierarchy = {
  SuperAdmin: 7,
  Admin: 6,
  HR: 5,
  GM: 4,
  Director: 4,
  HOD: 3,
  Manager: 2,
  Employee: 1,
};

/* ================= ADD EMPLOYEE ================= */
router.post("/add-employee", verifyToken, async (req, res) => {
  try {
    const currentUserRole = req.user.role;

    // 1. Role Authorization Check
    if (roleHierarchy[currentUserRole] < 4) {
      return res.status(403).json({ message: "Unauthorized to add employees" });
    }

    const {
      empid,
      empname,
      email,
      phone,
      designation,
      department,
      doj,
      role,
      cl,
      sl,
      lop,
      balance_leave,
      password,
    } = req.body;

    // 2. Hierarchy Check
    const targetRole = role || "Employee";
    if (roleHierarchy[currentUserRole] <= roleHierarchy[targetRole]) {
      return res.status(403).json({
        message: `As a ${currentUserRole}, you cannot create a ${targetRole} account.`,
      });
    }

    // 3. Validation
    if (!empid || !empname || !email || !password) {
      return res.status(400).json({ message: "Required fields missing" });
    }
    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must contain minimum 8 characters",
      });
    }

    // 4. Check for Existing Record (Active or Inactive)
    db.query(
      "SELECT empid, status FROM employees WHERE empid = ? OR email = ?",
      [empid, email],
      async (err, rows) => {
        if (err)
          return res.status(500).json({ message: "Database query error" });

        const hashedPassword = await bcrypt.hash(password, 10);

        if (rows.length > 0) {
          const existing = rows[0];

          // CASE A: Reactivate Inactive Employee (Welcome email NOT sent)
          if (existing.status === "Inactive") {
            const updateSql = `
              UPDATE employees SET 
                empname=?, email=?, phone=?, designation=?, department=?, doj=?, role=?, 
                cl=?, sl=?, lop=?, balance_leave=?, password=?, status='Active' 
              WHERE empid=?`;

            const params = [
              empname,
              email,
              phone,
              designation,
              department,
              doj || null,
              targetRole,
              parseFloat(cl) || 0,
              parseFloat(sl) || 0,
              parseFloat(lop) || 0,
              parseFloat(balance_leave) || 0,
              hashedPassword,
              existing.empid,
            ];

            db.query(updateSql, params, (err2) => {
              if (err2)
                return res.status(500).json({ message: "Reactivation failed" });
              return res.json({
                message: "Employee reactivated successfully ✅",
              });
            });
          }
          // CASE B: Record exists and is already Active
          else {
            return res.status(400).json({
              message: "Employee ID or Email already exists and is active",
            });
          }
        } else {
          // CASE C: Brand New Employee (Welcome email SENT)
          const insertSql = `
            INSERT INTO employees 
            (empid, empname, email, phone, designation, department, doj, role, cl, sl, lop, balance_leave, password, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`;

          const params = [
            empid,
            empname,
            email,
            phone,
            designation,
            department,
            doj || null,
            targetRole,
            parseFloat(cl) || 0,
            parseFloat(sl) || 0,
            parseFloat(lop) || 0,
            parseFloat(balance_leave) || 0,
            hashedPassword,
          ];

          db.query(insertSql, params, async (err3) => {
            if (err3) {
              if (err3.code === "ER_DUP_ENTRY")
                return res
                  .status(400)
                  .json({ message: "Duplicate ID or Email detected" });
              return res
                .status(500)
                .json({ message: "Failed to add new employee" });
            }

            // Send Welcome Mail to the new employee
            await sendWelcomeEmployeeMail(email, empid, password);

            await sendSuperAdminMail(
              "🆕 New Employee Added",
              `
    <h2>New Employee Added</h2>

    <table border="1" cellpadding="8" cellspacing="0">
      <tr><td><b>Employee ID</b></td><td>${empid}</td></tr>
      <tr><td><b>Name</b></td><td>${empname}</td></tr>
      <tr><td><b>Email</b></td><td>${email}</td></tr>
      <tr><td><b>Phone</b></td><td>${phone || "-"}</td></tr>
      <tr><td><b>Department</b></td><td>${department || "-"}</td></tr>
      <tr><td><b>Designation</b></td><td>${designation || "-"}</td></tr>
      <tr><td><b>Role</b></td><td>${targetRole}</td></tr>
      <tr><td><b>Added By</b></td><td>${req.user.empid}</td></tr>
    </table>
  `,
            );

            res.json({
              message: "Employee added successfully ✅",
            });
          });
        }
      },
    );
  } catch (error) {
    console.error("Add Employee Error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= GET EMPLOYEES ================= */
router.get("/employees", verifyToken, (req, res) => {
  db.query(
    `
    SELECT * FROM employees
    ORDER BY 
      CASE 
        WHEN status = 'Active' THEN 0
        ELSE 1
      END,
      sno DESC
    `,
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          message: "DB error",
        });
      }

      res.json(rows);
    },
  );
});

router.put("/tagging-cancel", verifyToken, (req, res) => {
  const { tagged_cancel_enabled } = req.body;

  db.query(
    `
    UPDATE app_settings
    SET tagged_cancel_enabled=?
    WHERE id=1
    `,
    [tagged_cancel_enabled],
    (err) => {
      if (err) {
        return res.status(500).json({
          message: "Update failed",
        });
      }

      res.json({
        message: "Updated successfully",
      });
    },
  );
});

/* ================= UPDATE EMPLOYEE ================= */
router.put("/edit/:empid", verifyToken, async (req, res) => {
  try {
    const { empid: currentUserEmpid, role: currentUserRole } = req.user;
    const targetEmpid = req.params.empid;

    if (currentUserEmpid === targetEmpid) {
      return res
        .status(400)
        .json({ message: "You cannot edit yourself here." });
    }

    db.query(
      "SELECT role FROM employees WHERE empid = ?",
      [targetEmpid],
      async (err, rows) => {
        try {
          if (err) {
            return res.status(500).json({ message: "Database error" });
          }

          if (rows.length === 0) {
            return res.status(404).json({ message: "Employee not found" });
          }

          const existingTargetRole = rows[0].role;
          const newRole = req.body.role || existingTargetRole;

          if (!(currentUserRole in roleHierarchy)) {
            return res
              .status(403)
              .json({ message: "Invalid current user role." });
          }

          if (!(existingTargetRole in roleHierarchy)) {
            return res
              .status(500)
              .json({ message: "Invalid target role in database." });
          }

          if (!(newRole in roleHierarchy)) {
            return res.status(400).json({ message: "Invalid role specified." });
          }

          if (
            roleHierarchy[currentUserRole] <= roleHierarchy[existingTargetRole]
          ) {
            return res.status(403).json({
              message: "Access denied: Target has equal or higher rank.",
            });
          }

          if (
            currentUserRole === "Admin" &&
            ["Admin", "SuperAdmin"].includes(newRole)
          ) {
            return res.status(403).json({
              message: "Admin cannot assign Admin or SuperAdmin role.",
            });
          }

          if (
            currentUserRole === "HR" &&
            ["Admin", "SuperAdmin", "Director", "GM"].includes(newRole)
          ) {
            return res.status(403).json({
              message: "HR cannot assign higher roles.",
            });
          }

          const {
            empname,
            email,
            phone,
            designation,
            department,
            doj,
            cl,
            sl,
            lop,
            balance_leave,
            password,
          } = req.body;

          if (
            isNaN(parseFloat(cl || 0)) ||
            isNaN(parseFloat(sl || 0)) ||
            isNaN(parseFloat(lop || 0)) ||
            isNaN(parseFloat(balance_leave || 0))
          ) {
            return res.status(400).json({
              message: "Invalid leave values",
            });
          }

          let updateQuery = `
            UPDATE employees
            SET empname=?, email=?, phone=?, designation=?, department=?, doj=?, role=?, cl=?, sl=?, lop=?, balance_leave=?
          `;

          const values = [
            empname,
            email,
            phone,
            designation,
            department,
            doj || null,
            newRole,
            parseFloat(cl) || 0,
            parseFloat(sl) || 0,
            parseFloat(lop) || 0,
            parseFloat(balance_leave) || 0,
          ];

          if (password && password.trim() !== "") {
            if (password.length < 8) {
              return res.status(400).json({
                message: "Password must contain minimum 8 characters",
              });
            }

            const hashed = await bcrypt.hash(password, 10);

            updateQuery += ", password = ?";

            values.push(hashed);
          }
          updateQuery += " WHERE empid = ?";
          values.push(targetEmpid);

          db.query(updateQuery, values, (err) => {
            if (err) {
              return res.status(500).json({ message: "Update failed" });
            }

            return res.json({ message: "Employee updated successfully" });
          });
        } catch (error) {
          return res.status(500).json({ message: "Server error" });
        }
      },
    );
  } catch (error) {
    return res.status(500).json({ message: "Server error" });
  }
});

/* ================= DELETE EMPLOYEE ================= */
router.delete("/delete/:empid", verifyToken, (req, res) => {
  const { role: currentUserRole } = req.user;
  const targetEmpid = req.params.empid;

  db.query(
    "SELECT role, empname, designation FROM employees WHERE empid = ?",
    [targetEmpid],
    (err, rows) => {
      if (err || rows.length === 0)
        return res.status(404).json({ message: "Employee not found" });

      if (roleHierarchy[currentUserRole] <= roleHierarchy[rows[0].role]) {
        return res
          .status(403)
          .json({ message: "Unauthorized: Target rank is too high." });
      }

      db.query(
        "UPDATE employees SET status = 'Inactive' WHERE empid = ?",
        [targetEmpid],
        async (err) => {
          if (err)
            return res.status(500).json({ message: "Delete failed" });

          await sendSuperAdminMail(
            "🚫 Employee Marked Inactive",
            `
            <h2>Employee Marked Inactive</h2>

            <table border="1" cellpadding="8" cellspacing="0">
              <tr>
                <td><b>Employee ID</b></td>
                <td>${targetEmpid}</td>
              </tr>
              <tr>
                <td><b>Employee Name</b></td>
                <td>${rows[0].empname || "N/A"}</td>
              </tr>
              <tr>
                <td><b>Designation</b></td>
                <td>${rows[0].designation || "N/A"}</td>
              </tr>
              <tr>
                <td><b>Role</b></td>
                <td>${rows[0].role}</td>
              </tr>
              <tr>
                <td><b>Action By</b></td>
                <td>${req.user.empid}</td>
              </tr>
            </table>
            `,
          );

          res.json({
            message: "Employee deactivated",
          });
        },
      );
    },
  );
});

/* ================= GET FULL EMPLOYEE DETAILS ================= */
router.get("/details/:empid", verifyToken, (req, res) => {
  const currentRole = req.user.role;
  if (currentRole !== "Admin" && currentRole !== "SuperAdmin") {
    return res.status(403).json({ message: "Unauthorized" });
  }

  const empid = req.params.empid;

  db.query(
    "SELECT * FROM employees WHERE empid = ?",
    [empid],
    (err, empRows) => {
      if (err || empRows.length === 0)
        return res.status(404).json({ message: "Employee not found" });

      const employee = empRows[0];

      db.query(
        `SELECT a.*, e.empname FROM audit_logs a JOIN employees e ON a.action_by = e.empid 
       WHERE a.leave_id IN (SELECT id FROM leaves WHERE empid = ?) ORDER BY a.action_time DESC`,
        [empid],
        (err, auditRows) => {
          if (err)
            return res.status(500).json({ message: "Audit fetch failed" });

          db.query(
            `SELECT l.* FROM leaves l WHERE l.empid = ? ORDER BY l.id DESC`,
            [empid],
            (err, leaveRows) => {
              if (err)
                return res.status(500).json({ message: "Leave fetch failed" });

              db.query(
                "SELECT empid, empname FROM employees",
                (err2, users) => {
                  const nameMap = {};
                  users.forEach((u) => (nameMap[String(u.empid)] = u.empname));

                  const updatedLeaves = leaveRows.map((r) => {
                    let flow = [];
                    let logs = [];
                    try {
                      flow =
                        typeof r.approval_flow_snapshot === "string"
                          ? JSON.parse(r.approval_flow_snapshot || "[]")
                          : r.approval_flow_snapshot || [];
                      logs =
                        typeof r.approval_logs === "string"
                          ? JSON.parse(r.approval_logs || "[]")
                          : r.approval_logs || [];
                    } catch (e) {}

                    return {
                      ...r,
                      flow: flow.map((f) => ({
                        ...f,
                        name: nameMap[String(f.user)] || "Unknown",
                      })),
                      approval_logs: logs.map((l) => ({
                        ...l,
                        name: nameMap[String(l.user)] || l.name,
                      })),
                    };
                  });

                  res.json({
                    employee,
                    leaveHistory: updatedLeaves,
                    auditLogs: auditRows,
                  });
                },
              );
            },
          );
        },
      );
    },
  );
});

/* ========= RESET PASSWORD FOR ALL ========= */
router.put("/reset-password-all", verifyToken, async (req, res) => {
  try {
    if (!["Admin", "SuperAdmin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    const { newPassword } = req.body;

    if (!newPassword) {
      return res.status(400).json({ message: "Password required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({
        message: "Password must contain minimum 8 characters",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    db.query(
      `UPDATE employees 
       SET password=? 
       WHERE status='Active' 
       AND role != 'SuperAdmin'`,
      [hashedPassword],
      (err, result) => {
        if (err) {
          console.error(err);
          return res.status(500).json({ message: "Reset failed" });
        }

        res.json({
          message: `Password reset for ${result.affectedRows} employees (excluding SuperAdmin) ✅`,
        });
      },
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.put("/reset-password-selected", verifyToken, async (req, res) => {
  try {
    if (!["Admin", "SuperAdmin"].includes(req.user.role)) {
      return res.status(403).json({
        message: "Unauthorized",
      });
    }

    let { empids, newPassword } = req.body;

    if (!Array.isArray(empids) || empids.length === 0) {
      return res.status(400).json({
        message: "No employees selected",
      });
    }

    if (!newPassword) {
      return res.status(400).json({
        message: "Password required",
      });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({
        message: "Password must contain minimum 8 characters",
      });
    }

    empids = [...new Set(empids)];
    empids = empids.filter((id) => String(id) !== String(req.user.empid));

    if (empids.length === 0) {
      return res.status(400).json({
        message: "You cannot reset your own password here",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    db.query(
      `
      UPDATE employees
      SET password = ?
      WHERE empid IN (?)
      AND role != 'SuperAdmin'
      `,
      [hashedPassword, empids],
      (err, result) => {
        if (err) {
          console.error(err);

          return res.status(500).json({
            message: "Password reset failed",
          });
        }

        res.json({
          message: `${result.affectedRows} employee passwords updated successfully`,
        });
      },
    );
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Server error",
    });
  }
});

router.delete("/bulk-delete", verifyToken, async (req, res) => {
  try {
    if (req.user.role !== "SuperAdmin") {
      return res.status(403).json({
        message: "Only SuperAdmin can bulk delete employees",
      });
    }

    let { empids } = req.body;

    if (!Array.isArray(empids) || empids.length === 0) {
      return res.status(400).json({
        message: "No employees selected",
      });
    }

    empids = [...new Set(empids)];
    empids = empids.filter((id) => String(id) !== String(req.user.empid));

    if (empids.length === 0) {
      return res.status(400).json({
        message: "You cannot delete your own account",
      });
    }

    db.query(
      `
      DELETE FROM employees
      WHERE empid IN (?)
      AND role != 'SuperAdmin'
      `,
      [empids],
      (err, result) => {
        if (err) {
          console.error("Bulk delete error:", err);

          return res.status(500).json({
            message: "Delete failed",
          });
        }

        res.json({
          message: `${result.affectedRows} employees deleted successfully`,
        });
      },
    );
  } catch (err) {
    console.error("Server error:", err);

    res.status(500).json({
      message: "Server error",
    });
  }
});

router.put("/bulk-inactive", verifyToken, async (req, res) => {
  try {
    if (!["Admin", "SuperAdmin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    let { empids } = req.body;

    if (!Array.isArray(empids) || empids.length === 0) {
      return res.status(400).json({ message: "No employees selected" });
    }

    empids = [...new Set(empids)];
    empids = empids.filter((id) => String(id) !== String(req.user.empid));

    if (empids.length === 0) {
      return res.status(400).json({
        message: "You cannot inactive your own account",
      });
    }

    db.query(
      `
      UPDATE employees 
      SET status = 'Inactive'
      WHERE empid IN (?)
      AND role != 'SuperAdmin'
      `,
      [empids],
      (err, result) => {
        if (err) {
          console.error("Bulk inactive error:", err);
          return res.status(500).json({
            message: "Inactive update failed",
          });
        }

        res.json({
          message: `${result.affectedRows} employees marked inactive successfully`,
        });
      },
    );
  } catch (err) {
    console.error("Server error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= REACTIVATE EMPLOYEE ================= */
router.put("/reactivate/:empid", verifyToken, (req, res) => {
  const { role: currentUserRole, empid: currentUserEmpid } = req.user;
  const targetEmpid = req.params.empid;

  if (String(currentUserEmpid) === String(targetEmpid)) {
    return res.status(400).json({
      message: "Invalid operation",
    });
  }

  db.query(
    "SELECT role, status FROM employees WHERE empid = ?",
    [targetEmpid],
    (err, rows) => {
      if (err || rows.length === 0) {
        return res.status(404).json({
          message: "Employee not found",
        });
      }

      const target = rows[0];

      if (roleHierarchy[currentUserRole] <= roleHierarchy[target.role]) {
        return res.status(403).json({
          message: "Unauthorized: Target rank too high",
        });
      }

      if (target.status === "Active") {
        return res.status(400).json({
          message: "Employee already active",
        });
      }

      db.query(
        `
        UPDATE employees
        SET status = 'Active'
        WHERE empid = ?
        `,
        [targetEmpid],
        (err2) => {
          if (err2) {
            return res.status(500).json({
              message: "Reactivation failed",
            });
          }

          res.json({
            message: "Employee reactivated successfully ✅",
          });
        },
      );
    },
  );
});

const multer = require("multer");
const XLSX = require("xlsx");
const fs = require("fs");

const upload = multer({
  dest: "uploads/",
});

const allowedRoles = [
  "Employee",
  "Manager",
  "HOD",
  "HR",
  "GM",
  "Director",
  "Admin",
];

/* =========================================================================
1. VALIDATION POPUP
   ========================================================================= */
router.post(
  "/validate-bulk-upload",
  verifyToken,
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const workbook = XLSX.readFile(req.file.path);
      const sheetName = workbook.SheetNames[0];
      const data = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);

      const errors = [];
      const validRows = [];

      const excelEmpIds = new Set();
      const excelEmails = new Set();

      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        const rowErrors = [];

        const empid = row.empid ? String(row.empid).trim() : "";
        const email = row.email ? String(row.email).trim() : "";

        if (!empid) {
          rowErrors.push("Employee ID missing");
        }
        if (!row.empname) {
          rowErrors.push("Employee Name missing");
        }

        if (row.role && !allowedRoles.includes(row.role)) {
          rowErrors.push("Invalid role");
        }
        if (
          email &&
          email !== "NA" &&
          email !== "N/A" &&
          !email.includes("@")
        ) {
          rowErrors.push("Invalid email");
        }
        if (row.doj && isNaN(new Date(row.doj).getTime())) {
          rowErrors.push("Invalid DOJ");
        }

        if (empid) {
          if (excelEmpIds.has(empid)) {
            rowErrors.push("Duplicate Employee ID in Excel");
          } else {
            excelEmpIds.add(empid);
          }
        }
        if (email && email !== "NA" && email !== "N/A") {
          if (excelEmails.has(email)) {
            rowErrors.push("Duplicate Email in Excel");
          } else {
            excelEmails.add(email);
          }
        }

        if (rowErrors.length > 0) {
          errors.push({
            rowNumber: i + 2,
            data: row,
            errors: rowErrors,
          });
        } else {
          validRows.push(row);
        }
      }

      fs.unlinkSync(req.file.path);
      res.json({ validRows, errors });
    } catch (err) {
      console.error(err);
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      res.status(500).json({ message: "Validation failed" });
    }
  },
);

/* =========================================================================
2. BULK UPLOAD FILE ENDPOINT
   ========================================================================= */
router.post(
  "/bulk-upload-employees",
  verifyToken,
  upload.single("file"),
  async (req, res) => {
    try {
      if (!["Admin", "SuperAdmin"].includes(req.user.role)) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const workbook = XLSX.readFile(req.file.path);
      const sheetName = workbook.SheetNames[0];
      const data = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);

      if (!data.length) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ message: "Excel is empty" });
      }

      let inserted = 0;
      let updated = 0;
      let skipped = 0;

      for (const emp of data) {
        try {
          if (!emp.empid || !emp.empname) {
            skipped++;
            continue;
          }

          const empid = String(emp.empid).trim();

          const existing = await new Promise((resolve) => {
            db.query(
              "SELECT role FROM employees WHERE empid = ?",
              [empid],
              (err, rows) => {
                if (err) return resolve(null);
                resolve(rows[0] || null);
              },
            );
          });

          const requestedRole = emp.role ? String(emp.role).trim() : "Employee";
          let role = "Employee";

          if (req.user.role === "SuperAdmin") {
            role = allowedRoles.includes(requestedRole)
              ? requestedRole
              : "Employee";
          } else if (req.user.role === "Admin") {
            const adminAllowed = [
              "Employee",
              "Manager",
              "HOD",
              "HR",
              "GM",
              "Director",
            ];
            role = adminAllowed.includes(requestedRole)
              ? requestedRole
              : "Employee";
          } else if (req.user.role === "HR") {
            const hrAllowed = ["Employee", "Manager", "HOD"];
            role = hrAllowed.includes(requestedRole)
              ? requestedRole
              : "Employee";
          }

          if (existing && existing.role === "SuperAdmin") {
            role = "SuperAdmin";
          }

          const empname = String(emp.empname).trim();
          const designation = emp.designation || null;
          const status =
            emp.status && ["Active", "Inactive"].includes(emp.status)
              ? emp.status
              : "Active";
          const cl = Number(emp.cl) || 0;
          const sl = Number(emp.sl) || 0;
          const lop = Number(emp.lop) || 0;
          const balance_leave = Number(emp.balance_leave) || 0;
          const department = emp.department || null;

          let email =
            emp.email && emp.email !== "NA" && emp.email !== "N/A"
              ? String(emp.email).trim()
              : null;
          let phone =
            emp.phone && emp.phone !== "NA" && emp.phone !== "N/A"
              ? String(emp.phone).trim()
              : null;

          let doj = null;
          if (emp.doj) {
            if (typeof emp.doj === "number") {
              doj = new Date((emp.doj - 25569) * 86400 * 1000)
                .toISOString()
                .split("T")[0];
            } else {
              doj = new Date(emp.doj).toISOString().split("T")[0];
            }
          }

          await new Promise((resolve) => {
            db.query(
              `
              INSERT INTO employees 
                (empid, empname, designation, status, cl, sl, lop, balance_leave, email, phone, role, department, doj)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE
                empname = VALUES(empname),
                designation = VALUES(designation),
                status = VALUES(status),
                cl = VALUES(cl),
                sl = VALUES(sl),
                lop = VALUES(lop),
                balance_leave = VALUES(balance_leave),
                email = VALUES(email),
                phone = VALUES(phone),
                role = VALUES(role),
                department = VALUES(department),
                doj = VALUES(doj)
              `,
              [
                empid,
                empname,
                designation,
                status,
                cl,
                sl,
                lop,
                balance_leave,
                email,
                phone,
                role,
                department,
                doj,
              ],
              (err, result) => {
                if (err) {
                  console.error(`Upsert Error (${empid}):`, err.message);
                  skipped++;
                } else {
                  if (result.affectedRows === 1) {
                    inserted++;
                  } else {
                    updated++;
                  }
                }
                resolve();
              },
            );
          });
        } catch (err) {
          console.error("Row Processing Error:", err);
          skipped++;
        }
      }

      fs.unlinkSync(req.file.path);

      res.json({
        message: `${inserted} Added, ${updated} Updated, ${skipped} Skipped`,
        inserted,
        updated,
        skipped,
      });
    } catch (err) {
      console.error("Bulk Upload Error:", err);
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      res.status(500).json({ message: "Bulk upload failed" });
    }
  },
);

/* =========================================================================
3. BULK UPLOAD CORRECTED JSON ENDPOINT (Sends welcome mail ONLY on new insert)
   ========================================================================= */
router.post("/bulk-upload-corrected", verifyToken, async (req, res) => {
  try {
    const employees = req.body.employees;

    if (!Array.isArray(employees) || employees.length === 0) {
      return res.status(400).json({ message: "No employee data received" });
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const emp of employees) {
      try {
        const empid = emp.empid ? String(emp.empid).trim() : "";
        if (!empid || !emp.empname) {
          skipped++;
          continue;
        }

        // 🔐 SECURITY LOOKUP: Fetch existing database account parameters
        const existing = await new Promise((resolve) => {
          db.query(
            "SELECT role FROM employees WHERE empid = ?",
            [empid],
            (err, rows) => {
              if (err) return resolve(null);
              resolve(rows[0] || null);
            },
          );
        });

        const email =
          emp.email && emp.email !== "NA" && emp.email !== "N/A"
            ? String(emp.email).trim()
            : null;
        const requestedRole = emp.role ? String(emp.role).trim() : "Employee";
        let safeRole = "Employee";

        if (req.user.role === "SuperAdmin") {
          safeRole = allowedRoles.includes(requestedRole)
            ? requestedRole
            : "Employee";
        } else if (req.user.role === "Admin") {
          const adminAllowed = [
            "Employee",
            "Manager",
            "HOD",
            "HR",
            "GM",
            "Director",
          ];
          safeRole = adminAllowed.includes(requestedRole)
            ? requestedRole
            : "Employee";
        } else if (req.user.role === "HR") {
          const hrAllowed = ["Employee", "Manager", "HOD"];
          safeRole = hrAllowed.includes(requestedRole)
            ? requestedRole
            : "Employee";
        }

        if (existing && existing.role === "SuperAdmin") {
          safeRole = "SuperAdmin";
        }

        let doj = null;
        if (emp.doj) {
          if (typeof emp.doj === "number") {
            doj = new Date((emp.doj - 25569) * 86400 * 1000)
              .toISOString()
              .split("T")[0];
          } else {
            doj = new Date(emp.doj).toISOString().split("T")[0];
          }
        }

        // Generate 8-digit password (or use sheet password if valid) for new inserts
        const plainPassword =
          emp.password && String(emp.password).trim().length >= 8
            ? String(emp.password).trim()
            : generateTempPassword();
        const hashedPassword = await bcrypt.hash(plainPassword, 10);

        // Password is included in INSERT only; ON DUPLICATE KEY UPDATE leaves existing password untouched
        await new Promise((resolve) => {
          db.query(
            `
            INSERT INTO employees 
              (empid, empname, designation, status, cl, sl, lop, balance_leave, email, phone, role, department, doj, password)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              empname = VALUES(empname),
              designation = VALUES(designation),
              status = VALUES(status),
              cl = VALUES(cl),
              sl = VALUES(sl),
              lop = VALUES(lop),
              balance_leave = VALUES(balance_leave),
              email = VALUES(email),
              phone = VALUES(phone),
              role = VALUES(role),
              department = VALUES(department),
              doj = VALUES(doj)
            `,
            [
              empid,
              String(emp.empname).trim(),
              emp.designation || null,
              emp.status || "Active",
              Number(emp.cl) || 0,
              Number(emp.sl) || 0,
              Number(emp.lop) || 0,
              Number(emp.balance_leave) || 0,
              email,
              emp.phone || null,
              safeRole,
              emp.department || null,
              doj,
              hashedPassword,
            ],
            async (err, result) => {
              if (err) {
                console.error(`Corrected Process Error (${empid}):`, err);
                skipped++;
              } else {
                if (result.affectedRows === 1) {
                  inserted++;

                  // Send welcome email to newly inserted employee
                  await sendWelcomeEmployeeMail(email, empid, plainPassword);

                  await sendSuperAdminMail(
                    "🆕 Employee Added via Bulk Upload",
                    `
                    <h2>Bulk Upload Employee Added</h2>
                    <table border="1" cellpadding="8" cellspacing="0">
                      <tr><td><b>Employee ID</b></td><td>${empid}</td></tr>
                      <tr><td><b>Name</b></td><td>${emp.empname}</td></tr>
                      <tr><td><b>Email</b></td><td>${email || "-"}</td></tr>
                      <tr><td><b>Role</b></td><td>${safeRole}</td></tr>
                    </table>`,
                  );
                } else {
                  // Existing employee updated -> Welcome email NOT sent
                  updated++;
                }
              }
              resolve();
            },
          );
        });
      } catch (err) {
        console.error(err);
        skipped++;
      }
    }

    res.json({
      message: `${inserted} Added, ${updated} Updated, ${skipped} Skipped`,
      inserted,
      updated,
      skipped,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Bulk upload failed" });
  }
});

/* =========================================================================
4. BULK HIERARCHY SAVE
   ========================================================================= */
router.post("/bulk-save", verifyToken, async (req, res) => {
  try {
    const { empids, flow } = req.body;
    if (!Array.isArray(empids) || empids.length === 0) {
      return res.status(400).json({ message: "No employees selected" });
    }

    db.query(
      `UPDATE employees SET approval_flow = ? WHERE empid IN (?)`,
      [JSON.stringify(flow), empids],
      (err, result) => {
        if (err) {
          console.error(err);
          return res
            .status(500)
            .json({ message: "Bulk hierarchy save failed" });
        }
        res.json({
          message: `${result.affectedRows} employees updated successfully`,
        });
      },
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= GET MAIL STATUS ================= */
router.get("/mail-status", verifyToken, (req, res) => {
  db.query("SELECT mail_enabled FROM app_settings LIMIT 1", (err, rows) => {
    if (err) {
      return res.status(500).json({
        message: "Failed to fetch mail status",
      });
    }

    const enabled = Number(rows[0]?.mail_enabled) === 1;

    res.json({ enabled });
  });
});

/* ================= TOGGLE MAIL STATUS ================= */
router.put("/toggle-mail", verifyToken, (req, res) => {
  if (req.user.role !== "SuperAdmin") {
    return res.status(403).json({
      message: "Only SuperAdmin can change mail settings",
    });
  }

  const { enabled } = req.body;

  db.query(
    "UPDATE app_settings SET mail_enabled = ? WHERE id = 1",
    [enabled],
    (err) => {
      if (err) {
        return res.status(500).json({
          message: "Failed to update mail setting",
        });
      }

      res.json({
        message: `Mail service ${enabled ? "enabled" : "disabled"} successfully`,
      });
    },
  );
});

/* ================= ENABLE BACKDATE ================= */
router.put("/toggle-backdate/:empid", verifyToken, (req, res) => {
  db.query(
    `
    UPDATE employees
    SET
      backdate_enabled_at =
        CASE
          WHEN allow_backdate = 0 THEN NOW()
          ELSE NULL
        END,
      allow_backdate = NOT allow_backdate
    WHERE empid = ?
    `,
    [req.params.empid],
    (err) => {
      if (err) {
        return res.status(500).json({
          message: "Update failed",
        });
      }

      res.json({
        message: "Backdate setting updated",
      });
    },
  );
});

router.get("/tag-settings", verifyToken, (req, res) => {
  db.query(
    `
    SELECT
      tagged_cancel_enabled,
      min_tag_users,
      max_tag_users,
      auto_logout_minutes
    FROM app_settings
    LIMIT 1
    `,
    (err, rows) => {
      if (err) {
        return res.status(500).json({
          message: "Failed to fetch settings",
        });
      }

      res.json(rows[0]);
    },
  );
});

router.put("/tag-settings", verifyToken, (req, res) => {
  if (req.user.role !== "SuperAdmin") {
    return res.status(403).json({
      message: "Unauthorized",
    });
  }

  const { tagged_cancel_enabled, min_tag_users, max_tag_users } = req.body;

  db.query(
    `
    UPDATE app_settings
    SET
      tagged_cancel_enabled=?,
      min_tag_users=?,
      max_tag_users=?
    WHERE id=1
    `,
    [tagged_cancel_enabled, min_tag_users, max_tag_users],
    (err) => {
      if (err) {
        return res.status(500).json({
          message: "Failed to save settings",
        });
      }

      res.json({
        message: "Settings updated successfully",
      });
    },
  );
});

router.get("/settings/tagging", verifyToken, (req, res) => {
  db.query(
    `
    SELECT
      tagged_cancel_enabled,
      min_tag_users,
      max_tag_users,
      auto_logout_minutes,
      backdate_auto_disable_hours
    FROM app_settings
    LIMIT 1
    `,
    (err, rows) => {
      if (err) {
        console.error("Database query error:", err);
        return res.status(500).json({
          message: "Failed to fetch settings",
        });
      }

      res.json(rows[0]);
    },
  );
});

router.put("/settings", (req, res) => {
  const {
    mail_enabled,
    tagged_cancel_enabled,
    min_tag_users,
    max_tag_users,
    auto_logout_minutes,
  } = req.body;

  db.query(
    `
    UPDATE app_settings
    SET
      mail_enabled=?,
      tagged_cancel_enabled=?,
      min_tag_users=?,
      max_tag_users=?,
      auto_logout_minutes=?
    WHERE id=1
    `,
    [
      mail_enabled,
      tagged_cancel_enabled,
      min_tag_users,
      max_tag_users,
      auto_logout_minutes,
    ],
    (err) => {
      if (err) {
        console.log("SETTINGS ERROR:", err);
        return res.status(500).json({
          message: err.message,
        });
      }

      res.json({ message: "Settings updated" });
    },
  );
});

router.put("/logout-time", verifyToken, (req, res) => {
  const { auto_logout_minutes } = req.body;

  db.query(
    `
    UPDATE app_settings
    SET auto_logout_minutes = ?
    WHERE id = 1
    `,
    [auto_logout_minutes],
    (err) => {
      if (err) {
        console.error("LOGOUT TIME UPDATE ERROR:", err);

        return res.status(500).json({
          message: "Update failed",
        });
      }

      res.json({
        message: "Logout timing updated successfully",
      });
    },
  );
});

router.put("/backdate-settings", verifyToken, (req, res) => {
  if (req.user.role !== "SuperAdmin") {
    return res.status(403).json({
      message: "Unauthorized",
    });
  }

  const { backdate_auto_disable_hours } = req.body;

  if (!backdate_auto_disable_hours || Number(backdate_auto_disable_hours) < 1) {
    return res.status(400).json({
      message: "Hours must be greater than 0",
    });
  }

  db.query(
    `
    UPDATE app_settings
    SET backdate_auto_disable_hours = ?
    WHERE id = 1
    `,
    [backdate_auto_disable_hours],
    (err) => {
      if (err) {
        console.error(err);

        return res.status(500).json({
          message: "Update failed",
        });
      }

      res.json({
        message: "Backdate auto disable setting updated successfully",
      });
    },
  );
});

/* ========= download full ========= */
router.get("/download-all", verifyToken, async (req, res) => {
  try {
    if (!["Admin", "SuperAdmin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    const { startDate, endDate } = req.query;

    const employees = await new Promise((resolve, reject) => {
      db.query("SELECT * FROM employees WHERE status='Active'", (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

    let leaveQuery = `
      SELECT l.*, e.empname
      FROM leaves l 
      JOIN employees e ON l.empid = e.empid
      WHERE e.status = 'Active'
    `;
    const queryParams = [];

    if (startDate && endDate) {
      leaveQuery += " AND l.from_date <= ? AND l.to_date >= ?";
      queryParams.push(endDate, startDate);
    }

    const leaves = await new Promise((resolve, reject) => {
      db.query(leaveQuery, queryParams, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

    const userMap = Object.fromEntries(
      employees.map((e) => [String(e.empid), e.empname]),
    );

    const empStats = {};
    employees.forEach((emp) => {
      empStats[emp.empid] = { total: 0, approved: 0, pending: 0, rejected: 0 };
    });

    leaves.forEach((l) => {
      if (!empStats[l.empid]) return;
      empStats[l.empid].total++;
      const status = l.final_status?.trim();
      if (status === "Approved") empStats[l.empid].approved++;
      else if (status === "Pending") empStats[l.empid].pending++;
      else if (status === "Rejected") empStats[l.empid].rejected++;
    });

    const workbook = new ExcelJS.Workbook();

    const empSheet = workbook.addWorksheet("Employees");
    empSheet.columns = [
      { header: "Emp ID", key: "empid", width: 15 },
      { header: "Name", key: "empname", width: 25 },
      { header: "Email", key: "email", width: 30 },
      { header: "Role", key: "role", width: 15 },
      { header: "Department", key: "department", width: 20 },
      { header: "Date Of Joined", key: "doj", width: 20 },
      { header: "Designation", key: "designation", width: 20 },
      { header: "Phone Number", key: "phone", width: 20 },
      { header: "CL Availed", key: "cl", width: 10 },
      { header: "SL", key: "sl", width: 10 },
      { header: "LOP", key: "lop", width: 10 },
      { header: "CL Balance", key: "balance_leave", width: 15 },
      { header: "Total Req", key: "total", width: 12 },
      { header: "Approved", key: "approved", width: 12 },
      { header: "Pending", key: "pending", width: 12 },
      { header: "Rejected", key: "rejected", width: 12 },
    ];

    empSheet.getRow(1).font = { bold: true };
    employees.forEach((emp) =>
      empSheet.addRow({ ...emp, ...empStats[emp.empid] }),
    );

    const leaveSheet = workbook.addWorksheet("Leave Details");
    leaveSheet.columns = [
      { header: "Emp ID", key: "empid", width: 15 },
      { header: "Employee Name", key: "empname", width: 25 },
      { header: "Reason", key: "reason", width: 30 },
      { header: "Region", key: "region", width: 15 },
      { header: "Project", key: "project", width: 20 },
      { header: "Start Date", key: "from_date", width: 15 },
      { header: "End Date", key: "to_date", width: 15 },
      { header: "Applied On", key: "applied_date", width: 15 },
      { header: "Time", key: "applied_time", width: 12 },
      { header: "No of Days", key: "days", width: 10 },
      { header: "Status", key: "final_status", width: 15 },
      { header: "Flow Level", key: "flow_level", width: 15 },
      { header: "Approved by", key: "flow_name", width: 35 },
      { header: "Remarks", key: "remarks", width: 50 },
    ];

    leaveSheet.getRow(1).font = { bold: true };
    leaveSheet.autoFilter = "A1:H1";

    leaves.forEach((l) => {
      let logs = [];
      try {
        logs =
          typeof l.approval_logs === "string"
            ? JSON.parse(l.approval_logs)
            : l.approval_logs || [];
      } catch (e) {
        logs = [];
      }
      logs = Array.isArray(logs) ? logs : [];

      let flow = [];
      try {
        flow =
          typeof l.approval_flow_snapshot === "string"
            ? JSON.parse(l.approval_flow_snapshot)
            : l.approval_flow_snapshot || [];
      } catch (e) {
        flow = [];
      }
      flow = Array.isArray(flow) ? flow : [];

      const appliedDate = l.applied_on
        ? new Date(l.applied_on).toLocaleDateString("en-GB")
        : "N/A";
      const appliedTime = l.applied_on
        ? new Date(l.applied_on).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          })
        : "N/A";

      const level1Log = logs.find(
        (x) => String(x.user) === String(flow[0]?.user),
      );

      leaveSheet.addRow({
        empid: l.empid,
        empname: l.empname,
        reason: l.reason || "-",
        region: l.region || "-",
        project: l.project || "-",
        from_date: l.from_date ? new Date(l.from_date) : "",
        to_date: l.to_date ? new Date(l.to_date) : "",
        applied_date: appliedDate,
        applied_time: appliedTime,
        days: l.days,
        final_status: l.final_status,
        flow_level: flow.length > 0 ? "Level 1" : "-",
        flow_name: flow[0]
          ? `${flow[0].role} - ${userMap[flow[0].user] || flow[0].user}`
          : "-",
        remarks: level1Log?.comment || "-",
      });

      for (let i = 1; i < flow.length; i++) {
        const flowLog = logs.find(
          (x) => String(x.user) === String(flow[i].user),
        );

        leaveSheet.addRow({
          flow_level: `Level ${i + 1}`,
          flow_name: `${flow[i].role} - ${userMap[flow[i].user] || flow[i].user}`,
          remarks: flowLog?.comment || "-",
        });
      }
      leaveSheet.addRow({});
    });

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=Report_${startDate || "All"}.xlsx`,
    );
    res.send(buffer);
  } catch (err) {
    console.error("❌ EXPORT ERROR:", err);
    res.status(500).json({ message: "Export failed" });
  }
});

/* ================= INDIVIDUAL DOWNLOADS ================= */
router.get("/download-leaves/:empid", verifyToken, async (req, res) => {
  const empid = req.params.empid;

  try {
    const leaves = await new Promise((resolve, reject) => {
      db.query(
        "SELECT * FROM leaves WHERE empid=? ORDER BY from_date DESC",
        [empid],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        },
      );
    });

    if (!leaves.length) {
      return res.status(404).json({ message: "No leave records found" });
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Leave History");

    sheet.columns = [
      { header: "From Date", key: "from_date", width: 15 },
      { header: "To Date", key: "to_date", width: 15 },
      { header: "Days", key: "days", width: 10 },
      { header: "Reason", key: "reason", width: 30 },
      { header: "Region", key: "region", width: 15 },
      { header: "Project", key: "project", width: 20 },
      { header: "Status", key: "final_status", width: 15 },
      { header: "Current Stage", key: "current_stage", width: 15 },
    ];

    leaves.forEach((leave) => {
      sheet.addRow(leave);
    });

    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename=leave_history_${empid}.xlsx`,
    );

    res.send(buffer);
  } catch (err) {
    console.error("❌ Leave Excel Error:", err);
    res.status(500).json({ message: "Failed to download leave history" });
  }
});

router.get("/download/:empid", verifyToken, async (req, res) => {
  const empid = req.params.empid;

  try {
    const empRows = await new Promise((resolve, reject) => {
      db.query(
        "SELECT * FROM employees WHERE empid=?",
        [empid],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        },
      );
    });

    if (!empRows.length) {
      return res.status(404).json({ message: "Employee not found" });
    }

    const emp = empRows[0];

    const leaves = await new Promise((resolve, reject) => {
      db.query(
        "SELECT * FROM leaves WHERE empid=? ORDER BY from_date DESC",
        [empid],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        },
      );
    });

    const workbook = new ExcelJS.Workbook();

    const sheet1 = workbook.addWorksheet("Employee Info");
    sheet1.columns = [
      { header: "Field", key: "field", width: 25 },
      { header: "Value", key: "value", width: 30 },
    ];

    Object.entries(emp).forEach(([key, value]) => {
      sheet1.addRow({ field: key, value });
    });

    const sheet2 = workbook.addWorksheet("Leave History");
    sheet2.columns = [
      { header: "From Date", key: "from_date", width: 15 },
      { header: "To Date", key: "to_date", width: 15 },
      { header: "Days", key: "days", width: 10 },
      { header: "Reason", key: "reason", width: 30 },
      { header: "Status", key: "final_status", width: 15 },
      { header: "Stage", key: "current_stage", width: 15 },
    ];

    leaves.forEach((l) => sheet2.addRow(l));

    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename=employee_${empid}.xlsx`,
    );

    res.send(buffer);
  } catch (err) {
    console.error("❌ Excel Error:", err);
    res.status(500).json({ message: "Failed to generate Excel" });
  }
});

module.exports = router;