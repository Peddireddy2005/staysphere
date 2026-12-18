// Strips MongoDB operator keys ("$gt", "a.b") from user input to prevent
// NoSQL operator injection.
const clean = (value) => {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      out[key] = clean(value[key]);
    }
    return out;
  }
  return value;
};

const sanitizeRequest = (req, res, next) => {
  if (req.body && typeof req.body === "object") req.body = clean(req.body);
  // Express 5 exposes req.query as a getter that re-parses on every access,
  // so mutating it in place has no effect. Redefine it with the cleaned copy.
  const cleanedQuery = clean(req.query);
  Object.defineProperty(req, "query", { value: cleanedQuery, writable: true, configurable: true, enumerable: true });
  next();
};

module.exports = sanitizeRequest;
