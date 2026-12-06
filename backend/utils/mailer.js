const nodemailer = require("nodemailer");
const db = require("../db");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/* ================= GENERIC MAIL SENDER ================= */
const sendMail = async (to, subject, html) => {
  try {
    // ✅ Check mail setting
    db.query(
      "SELECT mail_enabled FROM app_settings LIMIT 1",
      async (err, rows) => {
        if (err) {
          console.error("Mail setting fetch failed:", err);
          return;
        }

        // ✅ Mail disabled
        if (!rows.length || !rows[0].mail_enabled) {
          console.log("📴 Mail service disabled");
          return;
        }

        // ✅ Send mail
        await transporter.sendMail({
          from: `"Leave Portal" <${process.env.EMAIL_USER}>`,
          to,
          subject,
          html,
        });

        console.log("✅ Mail sent");
      }
    );
  } catch (err) {
    console.error("Mail send error:", err);
  }
};

module.exports = { sendMail };