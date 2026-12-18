const mongoose = require("mongoose");

const inventoryItemSchema = new mongoose.Schema({
  pg: { type: mongoose.Schema.Types.ObjectId, ref: "PG", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, enum: ["Furniture", "Appliance", "Keys", "Safety", "Kitchen", "Cleaning", "Other"], default: "Other" },
  quantity: { type: Number, required: true, min: 0, default: 1 },
  availableQuantity: { type: Number, required: true, min: 0, default: 1 },
  condition: { type: String, enum: ["new", "good", "fair", "needs_repair"], default: "good" },
  note: { type: String, default: "", maxlength: 500 },
  issuedItems: [{
    resident: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    quantity: { type: Number, required: true, min: 1 },
    issuedAt: { type: Date, default: Date.now },
    returnedAt: { type: Date, default: null },
    note: { type: String, default: "" },
  }],
}, { timestamps: true });

module.exports = mongoose.model("InventoryItem", inventoryItemSchema);
