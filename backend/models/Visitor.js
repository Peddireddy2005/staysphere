const mongoose = require("mongoose");

const visitorSchema = new mongoose.Schema({
  pg: { type: mongoose.Schema.Types.ObjectId, ref: "PG", required: true, index: true },
  resident: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, default: "", trim: true },
  purpose: { type: String, default: "Personal visit", maxlength: 300 },
  visitAt: { type: Date, required: true },
  status: { type: String, enum: ["pending", "approved", "denied", "checked_in", "checked_out"], default: "pending", index: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  checkedInAt: { type: Date, default: null },
  checkedOutAt: { type: Date, default: null },
  reviewNote: { type: String, default: "", maxlength: 500 },
}, { timestamps: true });

module.exports = mongoose.model("Visitor", visitorSchema);
