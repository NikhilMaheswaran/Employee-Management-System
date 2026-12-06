const express = require("express");
const db = require("../db");
const { verifyToken } = require("../middleware/authMiddleware");
const { sendMail } = require("../utils/mailer");
const sendWhatsApp = require("../utils/whatsapp");
const updateSession = require("../middleware/updateSession");
const router = express.Router();

/* ==================================================
   HELPERS
================================================== */
function calculateLeaveDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);

  let totalDays = 0;
  const dates = [];

  const temp = new Date(start);
  while (temp <= end) {
    dates.push(new Date(temp));
    temp.setDate(temp.getDate() + 1);
  }

  for (let i = 0; i < dates.length; i++) {
    const day = dates[i].getDay();

    if (day === 0) {
      // Sunday counted only when sandwiched between leave days
      if (i > 0 && i < dates.length - 1) {
        totalDays++;
      }
    } else {
      totalDays++;
    }
  }

  return totalDays;
}

function safeParse(data) {
  try {
    if (!data) return [];
    if (typeof data === "string") return JSON.parse(data);
    if (Array.isArray(data)) return data;
    return [];
  } catch {
    return [];
  }
}

const formatLogsHtml = (logs) => {
  if (!logs || logs.length === 0) {
    return "<p style='color:#777;'>No approvals yet</p>";
  }

  return logs
    .map(
      (l) => `
    <div style="border-left: 3px solid #007bff; padding-left: 10px; margin-bottom: 10px; background: #f9f9f9; padding: 8px;">
      <b>${l.role}:</b> ${l.name} <br/>
      <b>Status:</b> <span style="color: ${l.status === "Approved" ? "green" : "red"}">${l.status}</span> <br/>
      <b>Comment:</b> ${l.comment || "-"} <br/>
      <small style="color:#666;">Time: ${new Date(l.time).toLocaleString()}</small>
    </div>
  `,
    )
    .join("");
};

function rollbackAndRespond(connection, res, message, err) {
  return connection.rollback(() => {
    console.error(message, err);
    res.status(500).json({ message });
  });
}
/* ==================================================
   HELPERS FOR TAGGING VALIDATION & INSERTION
================================================== */
function normalizeStage(stage) {
  return String(stage || "").trim().toLowerCase();
}

function validateAndResolveTags(stage, rawTaggedUsers, allUsers) {
  const normalizedStage = normalizeStage(stage);
  const isManagerStage = normalizedStage === "manager";

  const cleanedIds = (Array.isArray(rawTaggedUsers) ? rawTaggedUsers : [])
    .map((id) => String(id).trim())
    .filter(Boolean);

  if (new Set(cleanedIds).size !== cleanedIds.length) {
    return { error: "Duplicate users are not allowed." };
  }

  // Resolve against actual DB employee records
  const matchedEmployees = cleanedIds
    .map((id) => allUsers.find((u) => String(u.empid).trim() === id))
    .filter(Boolean);

  if (matchedEmployees.length !== cleanedIds.length) {
    return { error: "One or more selected employees are invalid." };
  }

  // Manager stage: Mandatory 2 to 5 people, including at least 1 Director
  if (isManagerStage) {
    if (matchedEmployees.length < 2 || matchedEmployees.length > 5) {
      return {
        error:
          "Manager must tag at least 2 and at most 5 people, including at least 1 Director.",
      };
    }

    const directorCount = matchedEmployees.filter(
      (u) => String(u.role || "").trim().toLowerCase() === "director"
    ).length;

    if (directorCount < 1) {
      return {
        error:
          "At least 1 Director must be included among the 2 to 5 tagged employees.",
      };
    }
  } else {
    // HR, Director, and all other stages: tagging is optional, max 5 allowed
    if (matchedEmployees.length > 5) {
      return {
        error: "You cannot tag more than 5 people.",
      };
    }
  }

  return { validEmployees: matchedEmployees };
}

// Sequential inserts prevent InnoDB gap-lock deadlocks caused by parallel INSERT...SELECT
async function insertLeaveTags(executor, leaveId, employeesList, approverId, stage) {
  for (const emp of employeesList) {
    await new Promise((resolve, reject) => {
      executor.query(
        `
        INSERT INTO leave_tags (leave_id, tagged_empid, tagged_by, tagged_stage, can_cancel)
        SELECT ?, ?, ?, ?, 1
        WHERE NOT EXISTS (
          SELECT 1 FROM leave_tags
          WHERE leave_id = ? AND tagged_empid = ? AND tagged_stage = ?
        )
        `,
        [
          leaveId,
          emp.empid,
          approverId,
          stage,
          leaveId,
          emp.empid,
          stage,
        ],
        (err) => {
          if (err) return reject(err);
          resolve();
        }
      );
    });
  }
}

/* ==================================================
   APPLY LEAVE
================================================== */
router.post("/apply", verifyToken, (req, res) => {
  const {
    empid,
    reason,
    region,
    project,
    from_date,
    to_date,
    half_day = false,
  } = req.body;

  // 1. Validate mandatory payload fields
  if (!reason || !from_date || !to_date || !empid) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  // 2. Backdate Check Logic
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const fromDateObj = new Date(from_date);
  fromDateObj.setHours(0, 0, 0, 0);

  // Fetch the current employee's configuration to verify backdate permissions
  db.query(
    "SELECT empid, empname, approval_flow, allow_backdate, email FROM employees WHERE empid = ?",
    [empid],
    (errEmp, empRows) => {
      if (errEmp) {
        return res
          .status(500)
          .json({ message: "Database Error fetching employee profile" });
      }
      if (empRows.length === 0) {
        return res.status(400).json({ message: "Employee not found" });
      }

      const currentUser = empRows[0];
      const allowBackdate = currentUser.allow_backdate;

      // Restrict leave creation if user is backdating without permission
      if (!allowBackdate && fromDateObj < today) {
        return res.status(400).json({
          message: "Backdated leave is disabled for your account",
        });
      }

      // 3. Process Leave Metadata and Hierarchy
      let days;

      if (half_day) {
        if (from_date !== to_date) {
          return res.status(400).json({
            message: "Half Day leave can only be applied for a single date",
          });
        }

        days = 0.5;
      } else {
        days = calculateLeaveDays(from_date, to_date);
      }

      // Fetch all employees to map user IDs to names for the hierarchy email
      db.query("SELECT empid, empname FROM employees", (errAll, allUsers) => {
        if (errAll)
          return res
            .status(500)
            .json({ message: "Database Error fetching user directory" });

        const userMap = Object.fromEntries(
          allUsers.map((u) => [String(u.empid), u.empname]),
        );

        const flow = safeParse(currentUser.approval_flow);
        if (!flow || !flow.length) {
          return res.status(400).json({ message: "No hierarchy defined" });
        }

        const firstStage = flow[0];

        // 4. Save leave request with duplicate/overlapping date validation
db.query(
  `INSERT INTO leaves
    (
      empid,
      reason,
      region,
      project,
      from_date,
      to_date,
      days,
      current_stage,
      current_level,
      current_approver,
      final_status,
      approval_logs,
      approval_flow_snapshot
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?
    WHERE NOT EXISTS (
      SELECT 1
      FROM leaves
      WHERE empid = ?
        AND final_status IN ('Pending', 'Approved')
        AND from_date <= ?
        AND to_date >= ?
    )`,
  [
    empid,
    reason,
    region,
    project,
    from_date,
    to_date,
    days,
    firstStage.role,
    0,
    firstStage.user,
    JSON.stringify([]),
    JSON.stringify(flow),

    // Duplicate leave validation parameters
    empid,
    to_date,
    from_date
  ],
  (errInsert, insertResult) => {

    if (errInsert) {
      console.error("Leave Insert Error:", errInsert);

      return res.status(500).json({
        message: errInsert.sqlMessage || errInsert.message,
      });
    }

    // Check whether a leave was inserted
    if (insertResult.affectedRows === 0) {
      return res.status(409).json({
        message:
          "You have already applied for leave on this date or overlapping dates. Please cancel your previous leave request or wait until it is rejected before applying again."
      });
    }

  

            // 5. Query Approver email and notify them
            // 🌐 Configuration: Easily swap between environment states
            const FRONTEND_BASE_URL = process.env.FRONTEND_URL;

            db.query(
              "SELECT email, phone, empname FROM employees WHERE empid = ?",
              [firstStage.user],
              async (errApprover, approverRows) => {
                if (!errApprover && approverRows.length > 0) {
                  const flowHtml = flow
                    .map(
                      (f, i) =>
                        `<li><b>Level ${i + 1}:</b> ${f.role} (${userMap[f.user] || "Unknown"} - ${f.user})</li>`,
                    )
                    .join("");

                  // 🔀 DYNAMIC PATH ROUTING: Evaluates target page context dynamically
                  // Maps internal target roles ('Manager' -> '/manager', 'HR' -> '/hr', etc.)
                  // Falls back safely to '/manager' if something unexpected happens
                  const targetModule = String(
                    firstStage.role || "manager",
                  ).toLowerCase();
                  const approvalLink = `${FRONTEND_BASE_URL}/${targetModule}?leaveId=${insertResult.insertId}`;

                  const html = `
                    <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto; line-height: 1.6;">
                      <h2 style="color: #1677ff; border-bottom: 2px solid #f0f0f0; padding-bottom: 10px;">📩 New Leave Request Pending</h2>
                      <h3>👤 Employee: ${currentUser.empname} (#${empid})</h3>
                      <p><b>From:</b> ${from_date} | <b>To:</b> ${to_date} | <b>Days:</b> ${days}</p>
                      <p><b>Reason:</b> ${reason}</p>
                      <p><b>Project:</b> ${project || "-"} | <b>Region:</b> ${region || "-"}</p>
                      
                      <hr style="border: 0; border-top: 1px solid #e8e8e8; margin: 20px 0;"/>
                      
                      <h3>🔁 Approval Hierarchy</h3>
                      <ul style="padding-left: 20px; color: #555;">${flowHtml}</ul>
                      
                      <div style="margin-top: 30px; margin-bottom: 15px; text-align: center;">
                        <a
                          href="${approvalLink}"
                          style="
                            background: #1677ff;
                            color: #ffffff;
                            padding: 12px 28px;
                            text-decoration: none;
                            border-radius: 6px;
                            font-weight: bold;
                            display: inline-block;
                            box-shadow: 0 2px 4px rgba(22, 119, 255, 0.2);
                          "
                        >
                          Review Leave Request
                        </a>
                      </div>

                      <p style="margin-top: 20px; color: #8c8c8c; font-size: 12px; text-align: center;">
                        Clicking the workspace button redirects your browser directly to your dedicated ${firstStage.role} dashboard view.
                      </p>
                    </div>`;

                  try {
                    await sendMail(
                      approverRows[0].email,
                      "🔔 New Leave Approval Required",
                      html,
                    );

                    if (approverRows[0].phone) {
                      try {
                        await sendWhatsApp(
                          approverRows[0].phone,
                          `🔔 New Leave Request

Employee: ${currentUser.empname} (${empid})

From: ${from_date}
To: ${to_date}

Days: ${days}

Reason:
${reason}

Please login to EMS and review this request.`,
                        );
                      } catch (e) {
                        console.error("WhatsApp failed:", e);
                      }
                    }
                  } catch (e) {
                    console.error("Email delivery failed:", e);
                  }
                }
              },
            );

            // Instantly respond to client once database write succeeds
            return res.json({ message: `Sent to ${firstStage.role}`, days });
          },
        );
      });
    },
  );
});

router.put("/approve/:id", verifyToken, (req, res) => {
  const FRONTEND_BASE_URL = process.env.FRONTEND_URL;
  const leaveId = req.params.id;
  const approverId = req.user.empid;
  const comment = req.body.comment || "";
  const rawTaggedUsers = Array.isArray(req.body.taggedUsers)
    ? req.body.taggedUsers
    : [];

  db.query("SELECT * FROM leaves WHERE id=?", [leaveId], (err, rows) => {
    if (err || rows.length === 0) {
      return res.status(404).json({ message: "Leave not found" });
    }

    const leave = rows[0];

    if (leave.final_status === "Approved") {
      return res.json({ message: "Already approved" });
    }

    if (leave.current_approver != approverId) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    db.query(
      "SELECT empid, empname, email, phone, role FROM employees",
      (err2, allUsers) => {
        if (err2) {
          return res.status(500).json({ message: "User fetch error" });
        }

        const { error: tagError, validEmployees } = validateAndResolveTags(
          leave.current_stage,
          rawTaggedUsers,
          allUsers
        );

        if (tagError) {
          return res.status(400).json({ message: tagError });
        }

        const userMap = Object.fromEntries(
          allUsers.map((u) => [String(u.empid), u.empname])
        );
        const emailMap = Object.fromEntries(
          allUsers.map((u) => [String(u.empid), u.email])
        );
        const phoneMap = Object.fromEntries(
          allUsers.map((u) => [String(u.empid), u.phone])
        );
        const approverName = userMap[String(approverId)] || "Unknown";

        const logs = safeParse(leave.approval_logs);
        logs.push({
          role: leave.current_stage,
          user: approverId,
          name: approverName,
          status: "Approved",
          comment,
          time: new Date(),
        });

        const logsHtml = formatLogsHtml(logs);

        db.query(
          "SELECT empname, approval_flow FROM employees WHERE empid=?",
          [leave.empid],
          async (errFlow, empRow) => {
            if (errFlow || empRow.length === 0) {
              return res.status(500).json({ message: "Flow fetch error" });
            }

            const applicant = empRow[0];
            const flow = safeParse(applicant.approval_flow);
            const nextLevel = leave.current_level + 1;
            const flowHtml = flow
              .map(
                (f, i) =>
                  `<li><b>Level ${i + 1}:</b> ${f.role} (${userMap[f.user] || "Unknown"} - ${f.user})</li>`
              )
              .join("");

            // ==================== CASE A: FINAL APPROVAL ====================
            if (nextLevel >= flow.length) {
              db.getConnection((connErr, connection) => {
                if (connErr) {
                  return res
                    .status(500)
                    .json({ message: "Database connection failed" });
                }

                connection.beginTransaction((txErr) => {
                  if (txErr) {
                    connection.release();
                    return res
                      .status(500)
                      .json({ message: "Transaction start failed" });
                  }

                  connection.query(
                    "SELECT * FROM leaves WHERE id=? FOR UPDATE",
                    [leaveId],
                    (lockErr, lockedRows) => {
                      if (lockErr || lockedRows.length === 0) {
                        return rollbackAndRespond(
                          connection,
                          res,
                          "Leave lock failed",
                          lockErr
                        );
                      }

                      const lockedLeave = lockedRows[0];

                      if (lockedLeave.final_status === "Approved") {
                        return connection.rollback(() => {
                          connection.release();
                          res.json({ message: "Already approved" });
                        });
                      }

                      if (lockedLeave.current_approver != approverId) {
                        return connection.rollback(() => {
                          connection.release();
                          res.status(403).json({ message: "Unauthorized" });
                        });
                      }

                      connection.query(
                        "SELECT balance_leave, cl, lop FROM employees WHERE empid=? FOR UPDATE",
                        [lockedLeave.empid],
                        (balErr, balRows) => {
                          if (balErr || balRows.length === 0) {
                            return rollbackAndRespond(
                              connection,
                              res,
                              "Balance fetch failed",
                              balErr
                            );
                          }

                          let balance = Number(balRows[0].balance_leave || 0);
                          let lop = Number(balRows[0].lop || 0);
                          let cl = Number(balRows[0].cl || 0);

                          const leaveDays = Number(lockedLeave.days || 0);
                          let deductedBalance = 0;
                          let deductedLOP = 0;

                          if (balance >= leaveDays) {
                            deductedBalance = leaveDays;
                            balance -= leaveDays;
                            cl += leaveDays;
                          } else {
                            deductedBalance = balance;
                            deductedLOP = leaveDays - balance;
                            const usedCL = balance;
                            balance = 0;
                            cl += usedCL;
                            lop += deductedLOP;
                          }

                          connection.query(
                            "UPDATE employees SET balance_leave=?, cl=?, lop=? WHERE empid=?",
                            [balance, cl, lop, lockedLeave.empid],
                            (updBalErr) => {
                              if (updBalErr) {
                                return rollbackAndRespond(
                                  connection,
                                  res,
                                  "Balance update failed",
                                  updBalErr
                                );
                              }

                              connection.query(
                                "UPDATE leaves SET final_status='Approved', current_stage='Completed', current_approver=NULL, approval_logs=?, deducted_balance=?, deducted_lop=? WHERE id=?",
                                [
                                  JSON.stringify(logs),
                                  deductedBalance,
                                  deductedLOP,
                                  leaveId,
                                ],
                                async (updLeaveErr) => {
                                  if (updLeaveErr) {
                                    return rollbackAndRespond(
                                      connection,
                                      res,
                                      "Final approval update failed",
                                      updLeaveErr
                                    );
                                  }

                                  try {
                                    if (validEmployees.length > 0) {
                                      await insertLeaveTags(
                                        connection,
                                        leaveId,
                                        validEmployees,
                                        approverId,
                                        leave.current_stage
                                      );
                                    }
                                  } catch (tagInsErr) {
                                    return rollbackAndRespond(
                                      connection,
                                      res,
                                      `Tag saving failed: ${tagInsErr.sqlMessage || tagInsErr.message}`,
                                      tagInsErr
                                    );
                                  }

                                  connection.commit((commitErr) => {
                                    if (commitErr) {
                                      return rollbackAndRespond(
                                        connection,
                                        res,
                                        "Commit failed",
                                        commitErr
                                      );
                                    }

                                    connection.release();
                                    res.json({
                                      message: "Leave fully approved",
                                    });

                                    // 1. Notify Applicant
                                    const applicantEmail =
                                      emailMap[String(lockedLeave.empid)];
                                    const applicantPhone =
                                      phoneMap[String(lockedLeave.empid)];

                                    if (applicantEmail) {
                                      const historyLink = `${FRONTEND_BASE_URL}/history?leaveId=${leaveId}`;
                                      const applicantHtml = `
                                        <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; line-height: 1.6;">
                                          <h2 style="color: #16a34a;">✅ Leave Request Approved</h2>
                                          <p>Your custom workflow leave application request has been fully processed and approved.</p>
                                          <hr style="border:0; border-top:1px solid #e2e8f0; margin:15px 0;"/>
                                          ${logsHtml}
                                          <div style="margin-top: 25px; text-align: center;">
                                            <a href="${historyLink}" style="background: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">View Leave History</a>
                                          </div>
                                        </div>`;

                                      sendMail(
                                        applicantEmail,
                                        "Leave Approved ✅",
                                        applicantHtml
                                      ).catch((e) =>
                                        console.error("Applicant Mail Error:", e)
                                      );
                                    }

                                    if (applicantPhone) {
                                      sendWhatsApp(
                                        applicantPhone,
                                        `✅ *Leave Approved*\n\nHello ${applicant.empname},\n\nYour leave request has been approved.\n\n*From:* ${leave.from_date}\n*To:* ${leave.to_date}\n*Days:* ${leave.days}\n\nThank you.`
                                      ).catch((e) =>
                                        console.error(
                                          "Applicant WhatsApp Error:",
                                          e
                                        )
                                      );
                                    }

                                    // 2. Notify Tagged Observers
                                    validEmployees.forEach((emp) => {
                                      const targetEmail =
                                        emailMap[String(emp.empid)];
                                      const targetPhone =
                                        phoneMap[String(emp.empid)];

                                      if (targetEmail) {
                                        const taggedLeavesLink = `${FRONTEND_BASE_URL}/tagged-leaves?leaveId=${leaveId}&highlight=true`;
                                        const taggedHtml = `
                                          <div style="font-family: Arial, sans-serif; color:#333; line-height: 1.5; max-width: 600px; border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px;">
                                            <h2 style="color:#007bff; margin-top:0;">📌 You Have Been Tagged</h2>
                                            <p><b>${approverName}</b> has tagged you as an observer for the following approved leave application.</p>
                                            <hr style="border:0; border-top:1px solid #e2e8f0; margin:15px 0;"/>
                                            <h3>👤 Employee: ${applicant.empname} (#${leave.empid})</h3>
                                            <p><b>From:</b> ${leave.from_date} | <b>To:</b> ${leave.to_date} | <b>Total:</b> ${leave.days} Days</p>
                                            <p><b>Reason:</b> ${leave.reason}</p>
                                            <p><b>Project:</b> ${leave.project || "-"} | <b>Region:</b> ${leave.region || "-"}</p>
                                            <hr style="border:0; border-top:1px solid #e2e8f0; margin:15px 0;"/>
                                            <h3 style="color:#475569;">🔁 Approval Hierarchy</h3>
                                            <ul style="padding-left:20px; color:#475569;">${flowHtml}</ul>
                                            <h3 style="color:#475569;">📜 History Details</h3>
                                            ${logsHtml}
                                            <div style="text-align:center; margin-top:25px;">
                                              <a href="${taggedLeavesLink}" style="background:#1677ff; color:white; text-decoration:none; padding:12px 25px; border-radius:6px; display:inline-block; font-weight:bold;">
                                                View Tagged Leave
                                              </a>
                                            </div>
                                          </div>`;

                                        sendMail(
                                          targetEmail,
                                          "📌 You Have Been Tagged For Leave Monitoring",
                                          taggedHtml
                                        ).catch((e) =>
                                          console.error(
                                            `Tagged Observer Mail Error (${emp.empid}):`,
                                            e
                                          )
                                        );
                                      }

                                      if (targetPhone) {
                                        sendWhatsApp(
                                          targetPhone,
                                          `📌 *You Have Been Tagged*\n\n*${approverName}* has tagged you as an observer for an approved leave application.\n\n*Employee:* ${applicant.empname} (#${leave.empid})\n*From:* ${leave.from_date}\n*To:* ${leave.to_date}\n*Days:* ${leave.days}\n*Reason:* ${leave.reason}`
                                        ).catch((e) =>
                                          console.error(
                                            `Tagged Observer WhatsApp Error (${emp.empid}):`,
                                            e
                                          )
                                        );
                                      }
                                    });
                                  });
                                }
                              );
                            }
                          );
                        }
                      );
                    }
                  );
                });
              });
            }

            // ==================== CASE B: NEXT STAGE WORKFLOW ====================
            else {
              const nextStage = flow[nextLevel];

              // Save tags FIRST before advancing stage or responding
              try {
                if (validEmployees.length > 0) {
                  await insertLeaveTags(
                    db,
                    leaveId,
                    validEmployees,
                    approverId,
                    leave.current_stage
                  );
                }
              } catch (tagErr) {
                console.error("Tag mapping runtime update error:", tagErr);
                return res.status(500).json({
                  message: `Failed to save tagged employees: ${tagErr.sqlMessage || tagErr.message}`,
                });
              }

              db.query(
                "UPDATE leaves SET current_level=?, current_stage=?, current_approver=?, approval_logs=? WHERE id=?",
                [
                  nextLevel,
                  nextStage.role,
                  nextStage.user,
                  JSON.stringify(logs),
                  leaveId,
                ],
                (updErr) => {
                  if (updErr) {
                    return res
                      .status(500)
                      .json({ message: "Stage update failed" });
                  }

                  res.json({ message: `Moved to ${nextStage.role}` });

                  // 1. Send Notifications to Tagged Observers
                  validEmployees.forEach((emp) => {
                    const targetEmail = emailMap[String(emp.empid)];
                    const targetPhone = phoneMap[String(emp.empid)];

                    if (targetEmail) {
                      const taggedLeavesLink = `${FRONTEND_BASE_URL}/tagged-leaves?leaveId=${leaveId}`;
                      const taggedHtml = `
                        <div style="font-family: Arial, sans-serif; color:#333; line-height: 1.5; max-width: 600px; border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px;">
                          <h2 style="color:#007bff; margin-top:0;">📌 You Have Been Tagged</h2>
                          <p><b>${approverName}</b> has tagged you as an observer for the following leave application.</p>
                          <hr style="border:0; border-top:1px solid #e2e8f0; margin:15px 0;"/>
                          <h3>👤 Employee: ${applicant.empname} (#${leave.empid})</h3>
                          <p><b>From:</b> ${leave.from_date} | <b>To:</b> ${leave.to_date} | <b>Total:</b> ${leave.days} Days</p>
                          <p><b>Reason:</b> ${leave.reason}</p>
                          <p><b>Project:</b> ${leave.project || "-"} | <b>Region:</b> ${leave.region || "-"}</p>
                          <hr style="border:0; border-top:1px solid #e2e8f0; margin:15px 0;"/>
                          <h3 style="color:#475569;">🔁 Approval Hierarchy</h3>
                          <ul style="padding-left:20px; color:#475569;">${flowHtml}</ul>
                          <h3 style="color:#475569;">📜 History Details</h3>
                          ${logsHtml}
                          <div style="text-align:center; margin-top:25px;">
                            <a href="${taggedLeavesLink}" style="background:#1677ff; color:white; text-decoration:none; padding:12px 25px; border-radius:6px; display:inline-block; font-weight:bold;">
                              View Tagged Leave
                            </a>
                          </div>
                        </div>`;

                      sendMail(
                        targetEmail,
                        "📌 You Have Been Tagged",
                        taggedHtml
                      ).catch((e) => console.error(e));
                    }

                    if (targetPhone) {
                      sendWhatsApp(
                        targetPhone,
                        `📌 *You Have Been Tagged*\n\n*${approverName}* has tagged you as an observer.\n\n*Employee:* ${applicant.empname} (#${leave.empid})\n*From:* ${leave.from_date}\n*To:* ${leave.to_date}\n*Days:* ${leave.days}\n*Reason:* ${leave.reason}`
                      ).catch((e) => console.error(e));
                    }
                  });

                  // 2. Send Notifications to Next Approver
                  const nextApproverEmail = emailMap[String(nextStage.user)];
                  const nextApproverPhone = phoneMap[String(nextStage.user)];

                  if (nextApproverEmail) {
                    const targetModule = String(
                      nextStage.role || "manager"
                    ).toLowerCase();
                    const pendingWorkflowLink = `${FRONTEND_BASE_URL}/${targetModule}?leaveId=${leaveId}`;

                    const html = `
                      <div style="font-family: Arial, sans-serif; color:#333; max-width: 600px; line-height: 1.6;">
                        <h2 style="color: #007bff;">📩 Leave Pending Your Approval</h2>
                        <h3>👤 Employee: ${applicant.empname} (#${leave.empid})</h3>
                        <p><b>From:</b> ${leave.from_date} | <b>To:</b> ${leave.to_date} | <b>Days:</b> ${leave.days}</p>
                        <p><b>Reason:</b> ${leave.reason}</p>
                        <p><b>Project:</b> ${leave.project || "-"} | <b>Region:</b> ${leave.region || "-"}</p>
                        <hr style="border:0; border-top:1px solid #e2e8f0; margin:15px 0;"/>
                        <h3>🔁 Approval Hierarchy</h3>
                        <ul style="padding-left:20px; color:#555;">${flowHtml}</ul>
                        <h3>📜 Previous Approvals</h3>
                        ${logsHtml}
                        <div style="text-align:center; margin-top:25px;">
                          <a href="${pendingWorkflowLink}" style="background:#1677ff; color:white; text-decoration:none; padding:12px 25px; border-radius:6px; display:inline-block; font-weight:bold;">
                            Review Leave Request
                          </a>
                        </div>
                      </div>`;

                    sendMail(
                      nextApproverEmail,
                      "🔔 Leave Approval Required",
                      html
                    ).catch((mailErr) =>
                      console.error("Next approver mail failed", mailErr)
                    );
                  }

                  if (nextApproverPhone) {
                    sendWhatsApp(
                      nextApproverPhone,
                      `🔔 *Leave Approval Required*\n\n*Employee:* ${applicant.empname} (#${leave.empid})\n*From:* ${leave.from_date}\n*To:* ${leave.to_date}\n*Days:* ${leave.days}\n*Reason:* ${leave.reason}\n\nPlease review and process the request.`
                    ).catch((waErr) =>
                      console.error("Next approver WhatsApp failed", waErr)
                    );
                  }
                }
              );
            }
          }
        );
      }
    );
  });
});

/* ==================================================
    REJECT LEAVE
================================================== */
router.put("/reject/:id", verifyToken, (req, res) => {
  const leaveId = req.params.id;
  const approverId = req.user.empid;
  const comment = req.body.comment || "";
  const rawTaggedUsers = Array.isArray(req.body.taggedUsers)
    ? req.body.taggedUsers
    : [];

  db.query("SELECT * FROM leaves WHERE id=?", [leaveId], (err, rows) => {
    if (err || rows.length === 0) {
      return res.status(404).json({ message: "Leave not found" });
    }

    const leave = rows[0];
    if (leave.current_approver != approverId) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    db.query(
      "SELECT empid, empname, email, phone, role FROM employees",
      async (err2, allUsers) => {
        if (err2) {
          return res.status(500).json({ message: "User fetch error" });
        }

        // Enforce same tagging rules (count + min 1 Director) on Reject as well
        const { error: tagError, validEmployees } = validateAndResolveTags(
          leave.current_stage,
          rawTaggedUsers,
          allUsers
        );

        if (tagError) {
          return res.status(400).json({ message: tagError });
        }

        const userMap = Object.fromEntries(
          allUsers.map((u) => [String(u.empid), u.empname])
        );
        const emailMap = Object.fromEntries(
          allUsers.map((u) => [String(u.empid), u.email])
        );
        const phoneMap = Object.fromEntries(
          allUsers.map((u) => [String(u.empid), u.phone])
        );

        const approverName = userMap[String(approverId)] || "Unknown";

        const logs = safeParse(leave.approval_logs);
        logs.push({
          role: leave.current_stage,
          user: approverId,
          name: approverName,
          status: "Rejected",
          comment,
          time: new Date(),
        });

        const logsHtml = formatLogsHtml(logs);

        // Save tagged employees BEFORE marking rejected & responding
        try {
          if (validEmployees.length > 0) {
            await insertLeaveTags(
              db,
              leaveId,
              validEmployees,
              approverId,
              leave.current_stage
            );
          }
        } catch (tagErr) {
          console.error("Failed to tag employee on reject:", tagErr);
          return res.status(500).json({
            message: `Failed to save tagged employees: ${tagErr.sqlMessage || tagErr.message}`,
          });
        }

        db.query(
          "UPDATE leaves SET approval_logs=?, final_status='Rejected', current_stage='Rejected', current_approver=NULL WHERE id=?",
          [JSON.stringify(logs), leaveId],
          (updErr) => {
            if (updErr) {
              return res.status(500).json({ message: "Reject update failed" });
            }

            // Respond after DB writes succeed
            res.json({ message: "Leave Rejected" });

            // Notify applicant
            const applicant = allUsers.find((u) => u.empid == leave.empid);
            if (applicant?.email) {
              const html = `<h2>❌ Leave Rejected</h2><p>Your request was rejected.</p>${logsHtml}`;
              sendMail(applicant.email, "Leave Rejected ❌", html).catch(
                (mailErr) =>
                  console.error("Reject mail failed for applicant:", mailErr)
              );
            }

            if (applicant?.phone) {
              sendWhatsApp(
                applicant.phone,
                `❌ *Leave Rejected*\n\nHello ${applicant.empname},\n\nYour leave request has been rejected.\n\n*Reason:*\n${comment || "No comments"}\n\nPlease contact your approver for more information.`
              ).catch((waErr) =>
                console.error("Reject WhatsApp failed for applicant:", waErr)
              );
            }

            // Notify tagged employees
            validEmployees.forEach((emp) => {
              const targetEmail = emailMap[String(emp.empid)];
              const targetPhone = phoneMap[String(emp.empid)];

              if (targetEmail) {
                const taggedHtml = `
                  <h2>📌 You Have Been Tagged</h2>
                  <p>${approverName} tagged you while rejecting a leave request.</p>
                  <p>Employee : ${applicant ? applicant.empname : "Unknown Employee"}</p>
                  <p>Status : <b style="color:red;">Rejected</b></p>
                  <p>Reason : ${leave.reason || "No reason specified"}</p>
                  ${logsHtml}
                `;

                sendMail(
                  targetEmail,
                  "📌 Leave Rejected - You Have Been Tagged",
                  taggedHtml
                ).catch((tagMailErr) =>
                  console.error(
                    `Mail failed for tagged employee (${emp.empid}):`,
                    tagMailErr
                  )
                );
              }

              if (targetPhone) {
                sendWhatsApp(
                  targetPhone,
                  `📌 *Leave Rejected - You Have Been Tagged*\n\n*${approverName}* tagged you while rejecting a leave request.\n\n*Employee:* ${applicant ? applicant.empname : "Unknown Employee"}\n*Status:* Rejected\n*Reason:* ${leave.reason || "No reason specified"}`
                ).catch((tagWaErr) =>
                  console.error(
                    `WhatsApp failed for tagged employee (${emp.empid}):`,
                    tagWaErr
                  )
                );
              }
            });
          }
        );
      }
    );
  });
});

/* ==================================================
    HISTORY & PENDING
================================================== */
router.get("/pending", verifyToken, updateSession, (req, res) => {
  const approverId = req.user.empid;

  // 1. Fetch pending leaves where current user is involved
  db.query(
    `
    SELECT l.*, e.empname, e.designation,e.cl,e.sl,e.lop,e.balance_leave
    FROM leaves l
    JOIN employees e ON l.empid = e.empid
    WHERE l.current_approver = ? OR JSON_CONTAINS(l.approval_logs, JSON_OBJECT('user', ?))
    ORDER BY l.id DESC
    `,
    [approverId, approverId],
    (err, rows) => {
      if (err) return res.status(500).json({ message: "DB error" });

      // 2. Fetch the entire active tagging workspace history map records
      db.query(
        `
        SELECT 
          lt.leave_id,
          lt.tagged_empid,
          lt.tagged_stage,
          te.empname AS name,
          te.designation,
          tb.empname AS tagged_by_name
        FROM leave_tags lt
        JOIN employees te ON te.empid = lt.tagged_empid
        JOIN employees tb ON tb.empid = lt.tagged_by
        `,
        (tagErr, tagRows) => {
          if (tagErr) {
            console.error("⛔ TAG FETCH SQL ERROR:", tagErr);
            return res
              .status(500)
              .json({ message: "DB error fetching leaf tags" });
          }

          // 🔬 Temporary Debug Tracer Console Block
          console.log("🚀 TAG ROWS FETCHED:", tagRows);

          // Map the tags out by their specific leave identifier group key
          const tagMap = {};
          tagRows.forEach((t) => {
            if (!tagMap[t.leave_id]) {
              tagMap[t.leave_id] = [];
            }
            tagMap[t.leave_id].push({
              empid: t.tagged_empid,
              name: t.name,
              designation: t.designation,
              tagged_stage: t.tagged_stage,
              tagged_by_name: t.tagged_by_name,
            });
          });

          // 3. Fetch primary directory maps to resolve user display strings
          db.query("SELECT empid, empname FROM employees", (err2, users) => {
            if (err2) return res.status(500).json({ message: "DB error" });

            const userMap = Object.fromEntries(
              users.map((u) => [String(u.empid), u.empname]),
            );

            const formatted = rows.map((r) => ({
              ...r,
              approval_flow: safeParse(r.approval_flow_snapshot).map((f) => ({
                ...f,
                name: userMap[String(f.user)] || "Unknown",
              })),
              approval_logs: safeParse(r.approval_logs),
              tagged_users: tagMap[r.id] || [], // Inject array map cleanly into payload structure
            }));

            res.json(formatted);
          });
        },
      );
    },
  );
});

router.get("/history", verifyToken, updateSession, (req, res) => {
  const empid = req.user.empid;

  // Replaced query to incorporate LEFT JOIN for cancelled_by_name mapping
  db.query(
    `
    SELECT
      l.*,
      e.approval_flow,
      c.empname AS cancelled_by_name
    FROM leaves l
    JOIN employees e ON l.empid = e.empid
    LEFT JOIN employees c ON c.empid = l.cancelled_by
    WHERE l.empid=? 
    ORDER BY l.id DESC
    `,
    [empid],
    (err, rows) => {
      if (err) return res.status(500).json({ message: "DB error" });

      db.query("SELECT empid, empname FROM employees", (err2, users) => {
        if (err2) return res.status(500).json({ message: "DB error" });

        const map = Object.fromEntries(
          users.map((u) => [String(u.empid), u.empname]),
        );

        const updated = rows.map((r) => ({
          ...r,
          flow: safeParse(r.approval_flow_snapshot).map((f) => ({
            ...f,
            name: map[String(f.user)] || "Unknown",
          })),
          approval_logs: safeParse(r.approval_logs),
        }));
        console.log(updated[0]);
        res.json(updated);
      });
    },
  );
});

router.get("/tagged", verifyToken, updateSession, (req, res) => {
  db.query(
    `
    SELECT
      t.id AS tag_id,
      t.tagged_stage,
      tb.empname AS tagged_by_name,

      l.*,

      e.empname,
      e.designation,
      e.balance_leave,
      e.cl,
      e.lop,

      c.empname AS cancelled_by_name

    FROM leave_tags t

    JOIN leaves l
      ON l.id = t.leave_id

    JOIN employees e
      ON e.empid = l.empid

    LEFT JOIN employees tb
      ON tb.empid = t.tagged_by

    LEFT JOIN employees c
      ON c.empid = l.cancelled_by

    WHERE t.tagged_empid = ?

    ORDER BY l.id DESC
    `,
    [req.user.empid],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({
          message: "Failed",
        });
      }

      res.json(rows);
    },
  );
});

router.put("/settings/tagging-cancel", verifyToken, (req, res) => {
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
        message: "Updated",
      });
    },
  );
});

router.put("/tagged-cancel/:id", verifyToken, (req, res) => {
  const leaveId = req.params.id;
  const remarks = req.body.remarks;

  if (!remarks) {
    return res.status(400).json({
      message: "Remarks required",
    });
  }

  db.query(
    `
    SELECT *
    FROM leaves
    WHERE id=?
    `,
    [leaveId],
    (err, rows) => {
      if (err || !rows.length) {
        return res.status(404).json({
          message: "Leave not found",
        });
      }

      const leave = rows[0];

      if (leave.refund_processed) {
        return res.status(400).json({
          message: "Already cancelled",
        });
      }

      // 1. Revert leave balances on the employee record using accurate deducted values
      db.query(
        `
        UPDATE employees
        SET
          balance_leave = balance_leave + ?,
          lop = GREATEST(0, lop - ?),
          cl = GREATEST(0, cl - ?)
        WHERE empid=?
        `,
        [
          leave.deducted_balance,
          leave.deducted_lop,
          leave.deducted_balance,
          leave.empid,
        ],
        (updateErr) => {
          if (updateErr) {
            return res.status(500).json({
              message: "Refund failed",
            });
          }

          // 2. Mark the leave row as cancelled
          db.query(
            `
            UPDATE leaves
            SET
              final_status='Cancelled',
              cancelled_by=?,
              cancel_remarks=?,
              cancelled_on=NOW(),
              refund_processed=1
            WHERE id=?
            `,
            [req.user.empid, remarks, leaveId],
            (leaveUpdateErr) => {
              if (leaveUpdateErr) {
                return res.status(500).json({
                  message: "Failed to update leave status",
                });
              }

              // 3. Resolve names and emails together to eliminate nested loop dependencies
              db.query(
                `
                SELECT empid, empname, email 
                FROM employees 
                WHERE empid IN (?, ?)
                `,
                [leave.empid, req.user.empid],
                async (empErr, empRows) => {
                  if (empErr) {
                    console.error(
                      "Failed to query employee details for cancellation notification",
                      empErr,
                    );
                    return res.json({
                      message:
                        "Leave cancelled, but email dispatch skipped due to profile resolve error.",
                    });
                  }

                  // Establish simple local state lookup maps
                  const applicantRow = empRows.find(
                    (r) => String(r.empid) === String(leave.empid),
                  );
                  const cancellerRow = empRows.find(
                    (r) => String(r.empid) === String(req.user.empid),
                  );

                  const targetEmail = applicantRow?.email;
                  const cancelledByName =
                    cancellerRow?.empname ||
                    req.user.empname ||
                    `ID: #${req.user.empid}`;

                  if (targetEmail) {
                    try {
                      await sendMail(
                        targetEmail,
                        "Leave Cancelled ❌",
                        `
                        <div style="font-family: Arial, sans-serif; color:#333; line-height: 1.5; max-width: 600px; border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px;">
                          <h2 style="color: #dc2626; margin-top:0;">❌ Leave Application Cancelled</h2>
                          <p>Your approved leave has been cancelled by <b>${cancelledByName}</b>.</p>
                          
                          <table border="1" cellpadding="8" cellspacing="0" style="border-collapse: collapse; width:100%; border-color: #e2e8f0; margin-top: 15px;">
                            <tr style="background-color: #f8fafc;">
                              <td style="width: 30%;"><b>Cancelled By</b></td>
                              <td>${cancelledByName}</td>
                            </tr>
                            <tr>
                              <td><b>Employee ID</b></td>
                              <td>#${leave.empid}</td>
                            </tr>
                            <tr style="background-color: #f8fafc;">
                              <td><b>From Date</b></td>
                              <td>${new Date(leave.from_date).toLocaleDateString("en-GB")}</td>
                            </tr>
                            <tr>
                              <td><b>To Date</b></td>
                              <td>${new Date(leave.to_date).toLocaleDateString("en-GB")}</td>
                            </tr>
                            <tr style="background-color: #f8fafc;">
                              <td><b>Total Duration</b></td>
                              <td>${leave.days} Day(s)</td>
                            </tr>
                            <tr>
                              <td><b>Cancellation Remarks</b></td>
                              <td style="color: #b91c1c; font-weight: 500;">${remarks}</td>
                            </tr>
                          </table>

                          <br/>
                          <p style="font-size: 13px; color: #64748b; margin-bottom: 0;">
                            💡 Your balances have been safely credited back. Please contact the team observer if you believe this calculation is a mistake.
                          </p>
                        </div>
                        `,
                      );
                    } catch (mailSendErr) {
                      console.error("Mail dispatch failed:", mailSendErr);
                    }
                  }

                  return res.json({
                    message: "Leave cancelled and notification sent",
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

router.get("/team-leaves", verifyToken, updateSession, (req, res) => {
  const approverId = req.user.empid;

  // Helper utility to safely manage inconsistent database type returns
  function safeParseFlow(flowData) {
    if (!flowData) return [];

    // If it's already a parsed Array object, bypass JSON execution tracks
    if (Array.isArray(flowData)) return flowData;

    // If it's a single object map, wrap it into a clean iterable list layout
    if (typeof flowData === "object") return [flowData];

    if (typeof flowData === "string") {
      try {
        const parsed = JSON.parse(flowData);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch (e) {
        console.error(
          "Failed to parse structural flow layout payload string:",
          e,
        );
        return [];
      }
    }
    return [];
  }

  db.query(
    `
    SELECT
      empid,
      empname,
      designation,
      department,
      approval_flow
    FROM employees
    WHERE status='Active'
    `,
    (err, employees) => {
      if (err) {
        console.error("Employee directory retrieval error:", err);
        return res.status(500).json({ message: "Failed to fetch employees" });
      }

      // 🛡️ Defends seamlessly against native objects vs string payload mismatches
      const myEmployees = employees.filter((emp) => {
        const flow = safeParseFlow(emp.approval_flow);
        return flow.some((f) => String(f.user) === String(approverId));
      });

      const empIds = myEmployees.map((e) => e.empid);

      // Early break layer to prevent empty array SQL syntax exceptions
      if (!empIds.length) {
        return res.json([]);
      }

      db.query(
        `
        SELECT
          l.*,
          e.empname,
          e.designation,
          e.department
        FROM leaves l
        JOIN employees e ON e.empid = l.empid
        WHERE l.empid IN (?)
          AND l.final_status='Approved'
        ORDER BY l.from_date DESC
        `,
        [empIds],
        (leaveErr, leaves) => {
          if (leaveErr) {
            console.error("SQL Leave selection track error:", leaveErr);
            return res.status(500).json({ message: "Failed to fetch leaves" });
          }

          const today = new Date();

          const result = leaves.map((leave) => {
            let status = "Completed";

            const fromDate = new Date(leave.from_date);
            const toDate = new Date(leave.to_date);

            // Compute current temporal leave lifecycle context dynamically
            if (today >= fromDate && today <= toDate) {
              status = "On Leave";
            } else if (today < fromDate) {
              status = "Upcoming";
            }

            return {
              ...leave,
              leave_status: status,
            };
          });

          res.json(result);
        },
      );
    },
  );
});

router.delete("/cancel/:id", verifyToken, (req, res) => {
  const leaveId = req.params.id;
  const empid = req.user.empid;
  // 1. Read the cancellation reason from the body
  const { cancel_remarks } = req.body;

  // 2. Validate that a non-empty reason is provided
  if (!cancel_remarks || !cancel_remarks.trim()) {
    return res.status(400).json({
      message: "Cancellation reason is required",
    });
  }

  db.query("SELECT * FROM leaves WHERE id=?", [leaveId], (err, rows) => {
    if (err || rows.length === 0) {
      return res.status(404).json({ message: "Leave not found" });
    }

    const leave = rows[0];

    if (leave.empid != empid) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    if (
      leave.final_status !== "Pending" ||
      safeParse(leave.approval_logs).length > 0
    ) {
      return res
        .status(400)
        .json({ message: "Cannot cancel. Process already started." });
    }

    db.query(
      "SELECT empname FROM employees WHERE empid=?",
      [empid],
      (err2, userRows) => {
        if (err2 || userRows.length === 0) {
          return res.status(500).json({
            message: "Employee not found",
          });
        }

        const cancelledByName = userRows[0].empname;

        // 3. Update the SQL query with the new cancel_remarks field column
        db.query(
          `
          UPDATE leaves
          SET
            final_status='Cancelled',
            current_stage='Cancelled',
            current_approver=NULL,
            cancelled_by=?,
            cancelled_by_name=?,
            cancelled_on=NOW(),
            cancel_remarks=?
          WHERE id=?
          `,
          // 4. Pass array values in exactly the same position sequence as the fields above
          [empid, cancelledByName, cancel_remarks.trim(), leaveId],
          (updErr) => {
            if (updErr) {
              return res.status(500).json({ message: "Cancel failed" });
            }

            res.json({ message: "Leave withdrawn successfully" });
          },
        );
      },
    );
  });
});

module.exports = router;
