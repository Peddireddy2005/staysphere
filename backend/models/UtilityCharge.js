const mongoose = require("mongoose");

const utilityChargeSchema = new mongoose.Schema({
  pg: { type: mongoose.Schema.Types.ObjectId, ref: "PG", required: true, index: true },
  room: { type: mongoose.Schema.Types.ObjectId, ref: "Room", default: null },
  resident: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  category: { type: String, enum: ["Electricity", "Water", "Gas", "Internet", "Maintenance", "Other"], required: true },
  amount: { type: Number, required: true, min: 0 },
  billingMonth: { type: Number, required: true, min: 1, max: 12 },
  billingYear: { type: Number, required: true, min: 2020 },
  splitMode: { type: String, enum: ["per_room", "per_tenant", "individual"], default: "per_room" },
  units: { type: Number, min: 0, default: null },
  ratePerUnit: { type: Number, min: 0, default: null },
  note: { type: String, default: "", maxlength: 500 },
  status: { type: String, enum: ["pending", "paid"], default: "pending" },
  paidAt: { type: Date, default: null },
}, { timestamps: true });

utilityChargeSchema.index({ pg: 1, billingYear: 1, billingMonth: 1 });
module.exports = mongoose.model("UtilityCharge", utilityChargeSchema);
