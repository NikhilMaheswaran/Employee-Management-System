require("dotenv").config();

const mysql = require("mysql2");

const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,

  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
});

// Test database connection
db.getConnection((err, connection) => {
  if (err) {
    console.error("❌ MySQL connection failed:", err.message);
    return;
  }

  console.log("✅ MySql DataBase connected successfully");

  connection.ping((pingErr) => {
    if (pingErr) {
      console.error("❌ MySQL ping failed:", pingErr.message);
    } else {
      console.log("✅ MySQL connection pool ready");
    }

    connection.release();
  });
});

module.exports = db;