const twilio = require("twilio");

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

async function sendWhatsApp(to, message) {
  try {
    let phone = String(to).replace(/\D/g, "");

    // Indian number without country code
    if (phone.length === 10) {
      phone = "91" + phone;
    }

    // Already contains India country code
    if (phone.startsWith("91") && phone.length === 12) {
      phone = "+" + phone;
    }

    console.log("📱 Sending WhatsApp to:", phone);

    const response = await client.messages.create({
      from: "whatsapp:+14155238886",
      to: `whatsapp:${phone}`,
      body: message,
    });

    console.log("✅ WhatsApp Message SID:", response.sid);
    console.log("📱 WhatsApp Status:", response.status);

    return response;
  } catch (err) {
    console.error("❌ WhatsApp Error:", err.message);
    throw err;
  }
}

module.exports = sendWhatsApp;