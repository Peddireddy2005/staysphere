const inrFormatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const numberFormatter = new Intl.NumberFormat("en-IN");

/** ₹1,24,500 — Indian digit grouping. */
export const inr = (value) => inrFormatter.format(Number(value) || 0);
export const num = (value) => numberFormatter.format(Number(value) || 0);

export const shortDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
