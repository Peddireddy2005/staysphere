const dotenv = require("dotenv");
dotenv.config();

const { validateEnv } = require("./config/env");
validateEnv();

const { initSentry, Sentry, isConfigured } = require("./config/sentry");
initSentry();

const app = require("./app");
const connectDB = require("./config/db");
const logger = require("./config/logger");
const { initCronJobs } = require("./utils/cron");

connectDB();

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => logger.info(`[SERVER] Running on port ${PORT}`));

initCronJobs();

process.on("unhandledRejection", (err) => {
  logger.error(`[UNHANDLED REJECTION] ${err.message}`);
  if (isConfigured()) Sentry.captureException(err);
});

// The process is in an undefined state after an uncaught exception, so log it
// and exit — the process manager (Render/PM2/Docker) restarts a clean one.
process.on("uncaughtException", (err) => {
  logger.error(`[UNCAUGHT EXCEPTION] ${err.stack || err.message}`);
  if (isConfigured()) Sentry.captureException(err);
  setTimeout(() => process.exit(1), 500).unref();
});

const shutdown = (signal) => {
  logger.info(`[SERVER] ${signal} received, shutting down gracefully`);
  server.close(async () => {
    await require("mongoose").disconnect().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));