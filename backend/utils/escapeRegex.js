// Escapes user input so it can be safely embedded in a RegExp (prevents regex
// injection / ReDoS from search boxes and filters).
const escapeRegex = (value = "") => String(value).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

module.exports = escapeRegex;
