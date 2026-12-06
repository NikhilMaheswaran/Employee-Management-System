const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { sendMail } = require("../utils/mailer");
const { verifyToken } = require("../middleware/authMiddleware");
const { v4: uuidv4 } = require("uuid");
const sendWhatsApp = require("../utils/whatsapp");
const router = express.Router();

/* ================= LOGIN USING EMPID ================= */
router.post("/login", (req, res) => {
  const { empid, password } = req.body;

  if (!empid || !password) {
    return res
      .status(400)
      .json({ message: "Employee ID and password required" });
  }

  db.query(
    "SELECT * FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err) return res.status(500).json({ message: "Database error" });
      if (rows.length === 0)
        return res.status(401).json({ message: "Invalid Employee ID" });

      const user = rows[0];

      if (user.status !== "Active") {
        return res.status(403).json({ message: "Employee is inactive" });
      }

      const match = await bcrypt.compare(password, user.password);
      if (!match) return res.status(401).json({ message: "Wrong password" });

      // Generate unique session id
      const sessionId = uuidv4();

      // Detect client details
      const ip =
        req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip;

      const browser = req.headers["user-agent"] || "Unknown";

      db.query(
        `INSERT INTO user_sessions
         (session_id, empid, empname, designation, role, ip_address, browser)
         VALUES (?,?,?,?,?,?,?)`,
        [
          sessionId,
          user.empid,
          user.empname,
          user.designation,
          user.role,
          ip,
          browser,
        ],
      );

      const token = jwt.sign(
        {
          empid: user.empid,
          session_version: user.session_version,
          session_id: sessionId,
        },
        process.env.JWT_SECRET,
        {
          expiresIn: "1d",
        },
      );

      res.json({
        message: "Login successful",
        token,
        sessionId,
        user: {
          sno: user.sno,
          empid: user.empid,
          empname: user.empname,
          designation: user.designation,
          role: user.role,
          status: user.status,
          cl: user.cl,
          sl: user.sl,
          lop: user.lop,
          balance_leave: user.balance_leave,
          email: user.email,
        },
      });
    },
  );
});

/* ================= FORGOT PASSWORD USING EMPID ================= */
router.post("/forgot-password", (req, res) => {
  const { empid } = req.body;

  if (!empid) {
    return res.status(400).json({
      message: "Employee ID required",
    });
  }

  db.query(
    "SELECT * FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err) {
        return res.status(500).json({
          message: "Database error",
        });
      }

      if (rows.length === 0) {
        return res.status(404).json({
          message: "Employee not found",
        });
      }

      const user = rows[0];

      if (!user.email && !user.phone) {
        return res.status(400).json({
          message: "No email or WhatsApp number registered",
        });
      }

      // Generate OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();

      // OTP valid for 5 minutes
      const expiry = new Date(Date.now() + 5 * 60 * 1000);

      db.query(
        "UPDATE employees SET otp = ?, otp_expiry = ? WHERE empid = ?",
        [otp, expiry, empid],
        async (updateErr) => {
          if (updateErr) {
            console.error("OTP database update error:", updateErr);

            return res.status(500).json({
              message: "Failed to generate OTP",
            });
          }

          /* ==================================================
             SEND EMAIL OTP
          ================================================== */

          let emailSent = false;
          let whatsappSent = false;

          if (user.email) {
            try {
              await sendMail(
                user.email,
                "Your Password Reset OTP",
                `
                <div style="font-family:Arial,sans-serif;">
                  <h2>Password Reset Request</h2>

                  <p>Hello <b>${user.empname}</b>,</p>

                  <p>Your password reset OTP is:</p>

                  <h1 style="color:#2563eb; letter-spacing:5px;">
                    ${otp}
                  </h1>

                  <p>This OTP is valid for <b>5 minutes</b>.</p>

                  <p>If you did not request a password reset,
                  please ignore this email.</p>

                  <br>

                  <p>Regards,<br>
                  EMS Team</p>
                </div>
                `,
              );

              emailSent = true;
              console.log(`📧 Password reset OTP sent to ${user.email}`);
            } catch (mailErr) {
              console.error("❌ Password reset email failed:", mailErr);
            }
          }

          /* ==================================================
             SEND WHATSAPP OTP
          ================================================== */

          if (user.phone) {
            try {
              // Make sure WhatsApp number has +91
              let whatsappNumber = String(user.phone).trim();

              if (!whatsappNumber.startsWith("+")) {
                whatsappNumber = "+91" + whatsappNumber;
              }

              console.log(
                `📱 Sending Password Reset OTP WhatsApp to: ${whatsappNumber}`,
              );

              await sendWhatsApp(
                whatsappNumber,
                `🔐 *EMS Password Reset*

                  Hello ${user.empname},
 
                   Your password reset OTP is:

 *${otp}*

This OTP is valid for 5 minutes.

If you did not request this password reset, please ignore this message.

EMS Team`,
              );

              whatsappSent = true;

              console.log(
                `✅ Password reset OTP WhatsApp sent to ${whatsappNumber}`,
              );
            } catch (whatsappErr) {
              console.error("❌ Password reset WhatsApp failed:", whatsappErr);
            }
          }

          /* ==================================================
             RESPONSE
          ================================================== */

          if (!emailSent && !whatsappSent) {
            return res.status(500).json({
              message: "Failed to send OTP through email and WhatsApp",
            });
          }

          const maskedEmail = user.email
            ? user.email.replace(/^(.{2}).+(@.+)$/, "$1******$2")
            : null;

          let maskedPhone = null;

          if (user.phone) {
            const phone = String(user.phone);

            maskedPhone =
              phone.length >= 4 ? "******" + phone.slice(-4) : "******";
          }

          return res.json({
            message: "OTP sent successfully",
            email: maskedEmail,
            phone: maskedPhone,
            emailSent,
            whatsappSent,
          });
        },
      );
    },
  );
});
/* ================= RESET PASSWORD ================= */
router.post("/reset-password", async (req, res) => {
  const { empid, otp, newPassword } = req.body;

  if (!empid || !otp || !newPassword) {
    return res.status(400).json({
      message: "Employee ID, OTP and new password are required",
    });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({
      message: "Password must contain minimum 8 characters",
    });
  }

  db.query(
    "SELECT * FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err || rows.length === 0) {
        return res.status(404).json({
          message: "Invalid request",
        });
      }

      const user = rows[0];

      /* ================= OTP VALIDATION ================= */

      if (user.otp !== otp) {
        return res.status(400).json({
          message: "Invalid OTP",
        });
      }

      if (!user.otp_expiry || new Date(user.otp_expiry) < new Date()) {
        return res.status(400).json({
          message: "OTP expired",
        });
      }

      /* ================= HASH PASSWORD ================= */

      const hashedPassword = await bcrypt.hash(newPassword, 10);

      /* ================= UPDATE PASSWORD ================= */

      db.query(
        `
        UPDATE employees
        SET
          password = ?,
          otp = NULL,
          otp_expiry = NULL
        WHERE empid = ?
        `,
        [hashedPassword, empid],
        async (updateErr) => {
          if (updateErr) {
            console.error("Password reset database error:", updateErr);

            return res.status(500).json({
              message: "Failed to reset password",
            });
          }

          console.log(`✅ Password reset successful for ${empid}`);

          /* ==================================================
             SEND PASSWORD CHANGE CONFIRMATION EMAIL
          ================================================== */

          if (user.email) {
            try {
              await sendMail(
                user.email,
                "Password Changed Successfully",
                `
                <div style="font-family:Arial,sans-serif;">
                  <h2 style="color:#16a34a;">
                    ✅ Password Changed Successfully
                  </h2>

                  <p>Hello <b>${user.empname}</b>,</p>

                  <p>
                    Your EMS password has been changed successfully.
                  </p>

                  <p>
                    Your new password is:
                  </p>

                  <h2 style="color:#2563eb;">
                    ${newPassword}
                  </h2>

                  <p>
                    Please keep this password secure.
                  </p>

                  <p>
                    If you did not make this change,
                    contact the EMS administrator immediately.
                  </p>

                  <br>

                  <p>
                    Regards,<br>
                    EMS Team
                  </p>
                </div>
                `,
              );

              console.log(`📧 Password change email sent to ${user.email}`);
            } catch (mailErr) {
              console.error("❌ Password change email failed:", mailErr);
            }
          }

          /* ==================================================
             SEND NEW PASSWORD THROUGH WHATSAPP
          ================================================== */

          if (user.phone) {
            try {
              let whatsappNumber = String(user.phone).trim();

              if (!whatsappNumber.startsWith("+")) {
                whatsappNumber = "+91" + whatsappNumber;
              }

              console.log(
                `📱 Sending new password WhatsApp to: ${whatsappNumber}`,
              );

              await sendWhatsApp(
                whatsappNumber,
                `🔐 *EMS Password Changed Successfully*

Hello ${user.empname},

Your EMS password has been successfully changed.

Your new password is:

*${newPassword}*

Please keep this message secure.

If you did not make this password change, please contact the EMS administrator immediately.

EMS Team`,
              );

              console.log(`✅ New password WhatsApp sent to ${whatsappNumber}`);
            } catch (whatsappErr) {
              console.error("❌ New password WhatsApp failed:", whatsappErr);
            }
          }

          /* ================= FINAL RESPONSE ================= */

          return res.json({
            message: "Password reset successful. Notifications sent.",
          });
        },
      );
    },
  );
});

/* ================= GET FRESH USER DATA (WITH HIERARCHY FLAGS) ================= */
router.get("/user/:empid", (req, res) => {
  db.query(
    `SELECT 
        sno, 
        empid, 
        empname, 
        designation, 
        role, 
        status, 
        cl, 
        sl, 
        lop, 
        balance_leave, 
        email,
        approval_flow,        -- 🔥 Added for custom workflow
        is_custom_hierarchy   -- 🔥 Added for workflow detection
     FROM employees 
     WHERE empid = ?`,
    [req.params.empid],
    (err, rows) => {
      if (err) {
        console.error("Fetch user error:", err);
        return res.status(500).json({ message: "Database error" });
      }

      if (rows.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      // Return the complete user object including the new flags
      res.json(rows[0]);
    },
  );
});

/* ================= CHANGE PASSWORD (LOGGED IN USER) ================= */
router.post("/change-password", verifyToken, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  const empid = req.user.empid;

  if (!oldPassword || !newPassword) {
    return res.status(400).json({ message: "All fields required" });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({
      message: "Password must contain minimum 8 characters",
    });
  }

  db.query(
    "SELECT password FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err || rows.length === 0)
        return res.status(400).json({ message: "User not found" });

      const match = await bcrypt.compare(oldPassword, rows[0].password);

      if (!match)
        return res.status(401).json({ message: "Old password incorrect" });

      const hashedPassword = await bcrypt.hash(newPassword, 10);

      db.query(
        "UPDATE employees SET password = ? WHERE empid = ?",
        [hashedPassword, empid],
        (err) => {
          if (err)
            return res
              .status(500)
              .json({ message: "Failed to update password" });

          res.json({ message: "Password changed successfully" });
        },
      );
    },
  );
});

router.post("/force-logout", verifyToken, (req, res) => {
  if (req.user.role !== "SuperAdmin") {
    return res.status(403).json({
      message: "Unauthorized",
    });
  }

  const { empid } = req.body;

  db.query(
    "UPDATE employees SET session_version = session_version + 1 WHERE empid=?",
    [empid],
    (err) => {
      if (err) {
        return res.status(500).json({
          message: "Logout failed",
        });
      }

      res.json({
        message: "Employee session terminated",
      });
    },
  );
});

module.exports = router;
