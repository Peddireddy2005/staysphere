const mongoose = require("mongoose");

const roomSchema = new mongoose.Schema(
  {
    roomNumber: { type: String, required: true },
    capacity: { type: Number, required: true, min: 1 },
    occupancy: { type: Number, default: 0, min: 0 },
    rent: { type: Number, required: true, min: 0 },
    depositAmount: { type: Number, default: 0, min: 0 },
    pg: { type: mongoose.Schema.Types.ObjectId, ref: "PG", required: true },
    residents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // Bed-level occupancy. Existing room-level fields remain for backward compatibility.
    beds: [{
      bedNumber: { type: String, required: true },
      resident: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      status: { type: String, enum: ["available", "occupied", "maintenance"], default: "available" },
      rent: { type: Number, min: 0, default: null },
      depositAmount: { type: Number, min: 0, default: null },
    }],
    floor: { type: String, default: "" },
    type: { type: String, enum: ["Single", "Double", "Triple", "Dormitory", ""], default: "" },
    status: { type: String, enum: ["available", "occupied", "maintenance"], default: "available" },
  },
  { timestamps: true }
);

roomSchema.index({ pg: 1 });

module.exports = mongoose.model("Room", roomSchema);