const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");
const sanitizeRequest = require("./middleware/sanitize");

const logger = require("./config/logger");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { apiLimiter } = require("./middleware/rateLimiter");

const app = express();
app.set("trust proxy", 1);

app.use(helmet());
app.use(compression());

const allowedOrigins = (process.env.CLIENT_URLS || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      logger.warn(`[CORS] Blocked origin: ${origin}`);
      callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(sanitizeRequest);

if (process.env.NODE_ENV !== "test") {
  app.use(
    morgan(process.env.NODE_ENV === "production" ? "combined" : "dev", {
      stream: { write: (msg) => logger.info(msg.trim()) },
    })
  );
}

app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => {
  const dbState = ["disconnected", "connected", "connecting", "disconnecting"][require("mongoose").connection.readyState] || "unknown";
  res.json({ status: "ok", db: dbState, uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// --- Routes ------------------------------------------------------------------
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/pg", require("./routes/pgRoutes"));
app.use("/api/rooms", require("./routes/roomRoutes"));
app.use("/api/invites", require("./routes/inviteRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/complaints", require("./routes/complaintRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/reviews", require("./routes/reviewRoutes"));
app.use("/api/upload", require("./routes/uploadRoutes"));
app.use("/api/announcements", require("./routes/announcementRoutes"));
app.use("/api/staff", require("./routes/staffRoutes"));
app.use("/api/expenses", require("./routes/expenseRoutes"));
app.use("/api/activity-logs", require("./routes/activityLogRoutes"));
app.use("/api/search", require("./routes/searchRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
app.use("/api/operations", require("./routes/operationsRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));

app.get("/", (req, res) => res.send("StaySphere API running ✅"));

app.use(notFound);
app.use(errorHandler);

module.exports = app;