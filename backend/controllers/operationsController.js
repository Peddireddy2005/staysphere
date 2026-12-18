const mongoose = require("mongoose");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const PG = require("../models/PG");
const User = require("../models/User");
const Visitor = require("../models/Visitor");
const InventoryItem = require("../models/InventoryItem");
const TenantRequest = require("../models/TenantRequest");
const UtilityCharge = require("../models/UtilityCharge");
const { notify } = require("../utils/notify");

const ownedPG = async (pgId, ownerId) => {
  if (!mongoose.isValidObjectId(pgId)) throw new AppError("Invalid property", 400);
  const pg = await PG.findOne({ _id: pgId, owner: ownerId });
  if (!pg) throw new AppError("Property not found or access denied", 404);
  return pg;
};

const residentProperty = async (userId) => {
  const user = await User.findById(userId).select("assignedPG role");
  if (!user || user.role !== "resident" || !user.assignedPG) throw new AppError("You are not linked to an active property", 400);
  return user.assignedPG;
};

// Visitors: residents submit requests; owners approve, deny and record gate entry/exit.
exports.createVisitor = asyncHandler(async (req, res) => {
  const pgId = await residentProperty(req.user._id);
  const { name, phone, purpose, visitAt } = req.body;
  if (!name || !visitAt || Number.isNaN(new Date(visitAt).getTime())) throw new AppError("Visitor name and a valid visit date are required", 400);
  if (new Date(visitAt) < new Date()) throw new AppError("Visitor date cannot be in the past", 400);
  const visitor = await Visitor.create({ pg: pgId, resident: req.user._id, name, phone, purpose, visitAt });
  const pg = await PG.findById(pgId).select("owner name");
  await notify({ user: pg?.owner, title: "Visitor approval requested", message: `${req.user.name} registered a visitor: ${name}.`, type: "visitor", link: "/owner/visitors" });
  res.status(201).json(visitor);
});

exports.listVisitors = asyncHandler(async (req, res) => {
  let filter;
  if (req.user.role === "owner") {
    const pgs = req.params.pgId ? [await ownedPG(req.params.pgId, req.user._id)] : await PG.find({ owner: req.user._id }).select("_id");
    filter = { pg: { $in: pgs.map((pg) => pg._id) } };
  } else filter = { resident: req.user._id };
  const items = await Visitor.find(filter).populate("resident", "name phone email").sort({ visitAt: -1 }).limit(300);
  res.json(items);
});

exports.updateVisitor = asyncHandler(async (req, res) => {
  const visitor = await Visitor.findById(req.params.id).populate("pg", "owner");
  if (!visitor) throw new AppError("Visitor request not found", 404);
  if (visitor.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  const allowed = ["approved", "denied", "checked_in", "checked_out"];
  const next = req.body.status;
  if (!allowed.includes(next)) throw new AppError("Invalid visitor status", 400);
  const transitions = { approved: ["pending"], denied: ["pending"], checked_in: ["approved"], checked_out: ["checked_in"] };
  if (!transitions[next].includes(visitor.status)) throw new AppError(`Cannot change ${visitor.status} to ${next}`, 409);
  visitor.status = next;
  visitor.reviewedBy = req.user._id;
  visitor.reviewedAt = new Date();
  if (req.body.note) visitor.reviewNote = String(req.body.note).slice(0, 500);
  if (next === "checked_in") visitor.checkedInAt = new Date();
  if (next === "checked_out") visitor.checkedOutAt = new Date();
  await visitor.save();
  await notify({ user: visitor.resident, title: "Visitor request updated", message: `Your visitor request for ${visitor.name} is now ${next.replaceAll("_", " ")}.`, type: "visitor", link: "/resident/services" });
  res.json(visitor);
});

// Shared inventory with safe issue/return accounting.
exports.createInventoryItem = asyncHandler(async (req, res) => {
  const pg = await ownedPG(req.params.pgId, req.user._id);
  const quantity = Number(req.body.quantity);
  if (!req.body.name || !Number.isInteger(quantity) || quantity < 0) throw new AppError("Item name and a valid quantity are required", 400);
  const item = await InventoryItem.create({
    pg: pg._id, name: req.body.name, category: req.body.category,
    quantity, availableQuantity: quantity, condition: req.body.condition, note: req.body.note,
  });
  res.status(201).json(item);
});

exports.listInventory = asyncHandler(async (req, res) => {
  const pg = await ownedPG(req.params.pgId, req.user._id);
  res.json(await InventoryItem.find({ pg: pg._id }).populate("issuedItems.resident", "name email room").sort({ name: 1 }));
});

exports.updateInventoryItem = asyncHandler(async (req, res) => {
  const item = await InventoryItem.findById(req.params.id).populate("pg", "owner");
  if (!item) throw new AppError("Inventory item not found", 404);
  if (item.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  const { name, category, condition, note, quantity } = req.body;
  if (quantity !== undefined) {
    const q = Number(quantity);
    const currentlyIssued = item.quantity - item.availableQuantity;
    if (!Number.isInteger(q) || q < currentlyIssued) throw new AppError("Quantity cannot be less than items currently issued", 400);
    item.quantity = q;
    item.availableQuantity = q - currentlyIssued;
  }
  if (name !== undefined) item.name = name;
  if (category !== undefined) item.category = category;
  if (condition !== undefined) item.condition = condition;
  if (note !== undefined) item.note = note;
  await item.save();
  res.json(item);
});

exports.issueInventoryItem = asyncHandler(async (req, res) => {
  const item = await InventoryItem.findById(req.params.id).populate("pg", "owner");
  if (!item) throw new AppError("Inventory item not found", 404);
  if (item.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  const { residentId, quantity = 1, note = "" } = req.body;
  const count = Number(quantity);
  if (!mongoose.isValidObjectId(residentId) || !Number.isInteger(count) || count < 1 || count > item.availableQuantity) throw new AppError("Select a valid resident and available quantity", 400);
  const resident = await User.findOne({ _id: residentId, assignedPG: item.pg._id, role: "resident" });
  if (!resident) throw new AppError("Resident does not belong to this property", 400);
  item.issuedItems.push({ resident: residentId, quantity: count, note });
  item.availableQuantity -= count;
  await item.save();
  res.json(item);
});

exports.returnInventoryItem = asyncHandler(async (req, res) => {
  const item = await InventoryItem.findById(req.params.id).populate("pg", "owner");
  if (!item) throw new AppError("Inventory item not found", 404);
  if (item.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  const issued = item.issuedItems.id(req.params.issueId);
  if (!issued || issued.returnedAt) throw new AppError("Active issued item not found", 404);
  issued.returnedAt = new Date();
  item.availableQuantity = Math.min(item.quantity, item.availableQuantity + issued.quantity);
  await item.save();
  res.json(item);
});

// Resident requests with owner review notes.
exports.createTenantRequest = asyncHandler(async (req, res) => {
  const pgId = await residentProperty(req.user._id);
  const { type = "other", title, details = "" } = req.body;
  if (!title || !String(title).trim()) throw new AppError("Request title is required", 400);
  const item = await TenantRequest.create({ pg: pgId, resident: req.user._id, type, title, details });
  const pg = await PG.findById(pgId).select("owner");
  await notify({ user: pg?.owner, title: "New tenant request", message: `${req.user.name} submitted: ${title}.`, type: "system", link: "/owner/requests" });
  res.status(201).json(item);
});

exports.listTenantRequests = asyncHandler(async (req, res) => {
  let filter;
  if (req.user.role === "owner") {
    const pgs = req.params.pgId ? [await ownedPG(req.params.pgId, req.user._id)] : await PG.find({ owner: req.user._id }).select("_id");
    filter = { pg: { $in: pgs.map((pg) => pg._id) } };
  } else filter = { resident: req.user._id };
  res.json(await TenantRequest.find(filter).populate("resident", "name email phone").populate("reviewedBy", "name").sort({ createdAt: -1 }).limit(300));
});

exports.reviewTenantRequest = asyncHandler(async (req, res) => {
  const item = await TenantRequest.findById(req.params.id).populate("pg", "owner");
  if (!item) throw new AppError("Request not found", 404);
  if (item.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (!["approved", "rejected"].includes(req.body.status)) throw new AppError("Choose approved or rejected", 400);
  if (item.status !== "pending") throw new AppError("This request has already been reviewed", 409);
  item.status = req.body.status;
  item.reviewNote = String(req.body.note || "").slice(0, 1000);
  item.reviewedBy = req.user._id;
  item.reviewedAt = new Date();
  await item.save();
  await notify({ user: item.resident, title: "Request reviewed", message: `Your request “${item.title}” was ${item.status}.`, type: "system", link: "/resident/services" });
  res.json(item);
});

// Utility charges are records only; marking paid does not move money.
exports.createUtilityCharge = asyncHandler(async (req, res) => {
  const pg = await ownedPG(req.params.pgId, req.user._id);
  const amount = Number(req.body.amount);
  const month = Number(req.body.billingMonth);
  const year = Number(req.body.billingYear);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) throw new AppError("Enter a valid amount and billing month", 400);
  if (req.body.room && !await require("../models/Room").findOne({ _id: req.body.room, pg: pg._id })) throw new AppError("Room does not belong to this property", 400);
  if (req.body.resident && !await User.findOne({ _id: req.body.resident, assignedPG: pg._id })) throw new AppError("Resident does not belong to this property", 400);
  if (req.body.splitMode === "individual" && !req.body.resident) throw new AppError("Choose a resident for an individual charge", 400);
  const charge = await UtilityCharge.create({
    pg: pg._id, room: req.body.room || null, resident: req.body.resident || null,
    category: req.body.category, amount, billingMonth: month, billingYear: year,
    splitMode: req.body.splitMode, units: req.body.units, ratePerUnit: req.body.ratePerUnit, note: req.body.note,
  });
  res.status(201).json(charge);
});

exports.listUtilityCharges = asyncHandler(async (req, res) => {
  const pg = await ownedPG(req.params.pgId, req.user._id);
  res.json(await UtilityCharge.find({ pg: pg._id }).populate("room", "roomNumber").populate("resident", "name email").sort({ billingYear: -1, billingMonth: -1 }));
});

exports.updateUtilityCharge = asyncHandler(async (req, res) => {
  const charge = await UtilityCharge.findById(req.params.id).populate("pg", "owner");
  if (!charge) throw new AppError("Charge not found", 404);
  if (charge.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (req.body.status === "paid") { charge.status = "paid"; charge.paidAt = new Date(); }
  else if (req.body.status === "pending") { charge.status = "pending"; charge.paidAt = null; }
  else throw new AppError("Invalid charge status", 400);
  await charge.save();
  res.json(charge);
});

// Document review is deliberately an owner-recorded review, not government identity verification.
exports.reviewResidentDocument = asyncHandler(async (req, res) => {
  const { residentId, documentId } = req.params;
  const resident = await User.findById(residentId);
  if (!resident || resident.role !== "resident" || !resident.assignedPG) throw new AppError("Resident not found", 404);
  const pg = await PG.findOne({ _id: resident.assignedPG, owner: req.user._id });
  if (!pg) throw new AppError("Not authorized", 403);
  const document = resident.documents.id(documentId);
  if (!document) throw new AppError("Document not found", 404);
  if (!["verified", "rejected", "pending"].includes(req.body.status)) throw new AppError("Invalid review status", 400);
  document.status = req.body.status;
  document.reviewedBy = req.user._id;
  document.reviewedAt = new Date();
  document.reviewNote = String(req.body.note || "").slice(0, 500);
  await resident.save();
  res.json({ message: "Document review saved", document });
});
