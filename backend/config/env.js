// Fails fast at boot when mandatory configuration is missing or malformed,
// instead of crashing later on the first login / encrypted write.
const validateEnv = () => {
  const missing = ["MONGO_URI", "JWT_SECRET", "ENCRYPTION_KEY"].filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  if (!/^[0-9a-fA-F]{64}$/.test(process.env.ENCRYPTION_KEY)) {
    throw new Error("ENCRYPTION_KEY must be exactly 64 hexadecimal characters (32 bytes)");
  }
  if (process.env.NODE_ENV === "production" && process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters in production");
  }
};

module.exports = { validateEnv };
