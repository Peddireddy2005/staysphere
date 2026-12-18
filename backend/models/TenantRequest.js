const mongoose = require("mongoose");

const tenantRequestSchema = new mongoose.Schema({
  pg: { type: mongoose.Schema.Types.ObjectId, ref: "PG", required: true, index: true },
  resident: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: { type: String, enum: ["room_change", "move_out", "deposit_refund", "payment_review", "other"], default: "other" },
  title: { type: String, required: true, trim: true, maxlength: 150 },
  details: { type: String, default: "", maxlength: 2000 },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: "", maxlength: 1000 },
}, { timestamps: true });

module.exports = mongoose.model("TenantRequest", tenantRequestSchema);
