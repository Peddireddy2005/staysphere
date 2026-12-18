const PG = require("../models/PG");
const Room = require("../models/Room");
const Payment = require("../models/Payment");
const Complaint = require("../models/Complaint");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");
const { uploadBuffer, deleteImage } = require("../config/cloudinary");
const { logActivity } = require("../utils/activityLog");
const escapeRegex = require("../utils/escapeRegex");

// Fields an owner may set when creating/updating a listing. Anything else in
// the request body (owner, ratings, isActive…) is ignored — no mass-assignment.
const PG_FIELDS = [
  "name", "address", "pincode", "city", "locality", "description", "amenities", "contactPhone", "rules",
  "gender", "hasFood", "hasAC", "hasParking", "hasWifi", "hasLaundry", "sharingTypes", "location",
];
const pickPGFields = (body) =>
  Object.fromEntries(PG_FIELDS.filter((key) => body[key] !== undefined).map((key) => [key, body[key]]));

const createPG = asyncHandler(async (req, res) => {
  logger.info(`[CREATE PG] ${req.user.email} ${req.body.name}`);
  const pg = await PG.create({ ...pickPGFields(req.body), owner: req.user._id });
  logger.info(`[CREATE PG] Created: ${pg._id} ${pg.name}`);
  await logActivity({ owner: req.user._id, actor: req.user._id, action: "PG Created", entityType: "PG", entityId: pg._id, details: pg.name });
  res.status(201).json(pg);
});

const getAllPGs = asyncHandler(async (req, res) => {
  const { city, locality, search, minRent, maxRent, gender, food, ac, parking, wifi, laundry, sharing } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Number(req.query.limit) || 12);
  const sort = req.query.sort || "newest";

  const filter = { isActive: true, isArchived: { $ne: true } };
  if (city) filter.city = new RegExp(escapeRegex(city), "i");
  if (locality) filter.locality = new RegExp(escapeRegex(locality), "i");
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: rx }, { city: rx }, { locality: rx }];
  }
  if (minRent || maxRent) {
    filter["rentRange.min"] = {};
    if (minRent) filter["rentRange.min"].$gte = Number(minRent);
    if (maxRent) filter["rentRange.min"].$lte = Number(maxRent);
  }
  if (gender) filter.gender = gender;
  if (food) filter.hasFood = true;
  if (ac) filter.hasAC = true;
  if (parking) filter.hasParking = true;
  if (wifi) filter.hasWifi = true;
  if (laundry) filter.hasLaundry = true;
  if (sharing) filter.sharingTypes = sharing;

  const sortMap = {
    newest: { createdAt: -1 },
    low_price: { "rentRange.min": 1 },
    high_price: { "rentRange.min": -1 },
    rating: { ratingsAverage: -1 },
  };

  const [pgs, total] = await Promise.all([
    PG.find(filter)
      .populate("owner", "name email phone")
      .sort(sortMap[sort] || sortMap.newest)
      .skip((page - 1) * limit)
      .limit(limit),
    PG.countDocuments(filter),
  ]);

  // One aggregation for every PG on the page instead of a query per PG.
  const roomStats = await Room.aggregate([
    { $match: { pg: { $in: pgs.map((pg) => pg._id) } } },
    { $group: { _id: "$pg", totalRooms: { $sum: 1 }, vacantBeds: { $sum: { $subtract: ["$capacity", "$occupancy"] } } } },
  ]);
  const statsByPG = new Map(roomStats.map((s) => [s._id.toString(), s]));
  const pgData = pgs.map((pg) => {
    const stats = statsByPG.get(pg._id.toString());
    return { ...pg.toObject(), totalRooms: stats?.totalRooms || 0, vacantBeds: Math.max(0, stats?.vacantBeds || 0) };
  });

  res.json({
    pgs: pgData,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    total,
  });
});

const getCities = asyncHandler(async (req, res) => {
  const cities = await PG.distinct("city", { isActive: true });
  res.json(cities.sort());
});

const getOwnerPGs = asyncHandler(async (req, res) => {
  const pgs = await PG.find({ owner: req.user._id });

  const roomStats = await Room.aggregate([
    { $match: { pg: { $in: pgs.map((pg) => pg._id) } } },
    { $group: { _id: "$pg", totalRooms: { $sum: 1 }, totalResidents: { $sum: "$occupancy" }, vacantBeds: { $sum: { $subtract: ["$capacity", "$occupancy"] } } } },
  ]);
  const statsByPG = new Map(roomStats.map((s) => [s._id.toString(), s]));
  res.json(
    pgs.map((pg) => {
      const stats = statsByPG.get(pg._id.toString());
      return { ...pg.toObject(), totalRooms: stats?.totalRooms || 0, totalResidents: stats?.totalResidents || 0, vacantBeds: stats?.vacantBeds || 0 };
    })
  );
});

const getPGById = asyncHandler(async (req, res) => {
  const pg = await PG.findById(req.params.id).populate("owner", "name email phone");
  if (!pg) throw new AppError("PG not found", 404);
  res.json(pg);
});

const assertOwnership = (pg, userId) => {
  if (pg.owner.toString() !== userId.toString()) {
    throw new AppError("Not authorized", 403);
  }
};

const updatePG = asyncHandler(async (req, res) => {
  const pg = await PG.findById(req.params.id);
  if (!pg) throw new AppError("PG not found", 404);
  assertOwnership(pg, req.user._id);

  const updated = await PG.findByIdAndUpdate(req.params.id, pickPGFields(req.body), { new: true, runValidators: true });
  logger.info(`[UPDATE PG] ${pg.name}`);
  await logActivity({ owner: req.user._id, actor: req.user._id, action: "PG Updated", entityType: "PG", entityId: pg._id, details: pg.name });
  res.json(updated);
});

const archivePG = asyncHandler(async (req, res) => {
  const pg = await PG.findById(req.params.id);
  if (!pg) throw new AppError("PG not found", 404);
  assertOwnership(pg, req.user._id);
  pg.isArchived = !pg.isArchived;
  await pg.save();
  await logActivity({ owner: req.user._id, actor: req.user._id, action: pg.isArchived ? "PG Archived" : "PG Unarchived", entityType: "PG", entityId: pg._id, details: pg.name });
  res.json(pg);
});

const deletePG = asyncHandler(async (req, res) => {
  const pg = await PG.findById(req.params.id);
  if (!pg) throw new AppError("PG not found", 404);
  assertOwnership(pg, req.user._id);

  const occupied = await Room.countDocuments({ pg: pg._id, occupancy: { $gt: 0 } });
  if (occupied > 0) {
    throw new AppError("This PG still has residents. Vacate them first, or archive the PG instead.", 400);
  }

  await Promise.all((pg.images || []).map((img) => deleteImage(img.publicId)));
  await Room.deleteMany({ pg: pg._id });
  await pg.deleteOne();
  logger.info(`[DELETE PG] ${pg.name}`);
  await logActivity({ owner: req.user._id, actor: req.user._id, action: "PG Deleted", entityType: "PG", entityId: pg._id, details: pg.name });
  res.json({ message: "PG deleted" });
});

const uploadPGImages = asyncHandler(async (req, res) => {
  const pg = await PG.findById(req.params.id);
  if (!pg) throw new AppError("PG not found", 404);
  assertOwnership(pg, req.user._id);

  if (!req.files || req.files.length === 0) throw new AppError("No images uploaded", 400);
  if ((pg.images?.length || 0) + req.files.length > 8) {
    throw new AppError("A PG can have at most 8 images", 400);
  }

  const uploaded = await Promise.all(req.files.map((f) => uploadBuffer(f.buffer, "smart-pg/pgs")));
  pg.images.push(...uploaded.map((u) => ({ url: u.url, publicId: u.publicId })));
  await pg.save();

  res.json(pg);
});

const deletePGImage = asyncHandler(async (req, res) => {
  const pg = await PG.findById(req.params.id);
  if (!pg) throw new AppError("PG not found", 404);
  assertOwnership(pg, req.user._id);

  const image = pg.images.find((img) => img._id.toString() === req.params.imageId);
  if (!image) throw new AppError("Image not found", 404);

  await deleteImage(image.publicId);
  pg.images = pg.images.filter((img) => img._id.toString() !== req.params.imageId);
  await pg.save();

  res.json(pg);
});

const getOwnerStats = asyncHandler(async (req, res) => {
  const pgs = await PG.find({ owner: req.user._id });
  const pgIds = pgs.map((p) => p._id);
  const rooms = await Room.find({ pg: { $in: pgIds } });
  const totalResidents = rooms.reduce((sum, r) => sum + r.occupancy, 0);
  const totalCapacity = rooms.reduce((sum, r) => sum + r.capacity, 0);
  const occupancyPct = totalCapacity > 0 ? Math.round((totalResidents / totalCapacity) * 100) : 0;
  const now = new Date();
  const pendingPayments = await Payment.countDocuments({
    pg: { $in: pgIds }, status: { $in: ["pending", "pending_approval", "partially_paid"] },
    month: now.getMonth() + 1, year: now.getFullYear(),
  });
  const openComplaints = await Complaint.countDocuments({
    pg: { $in: pgIds }, status: { $in: ["pending", "in-progress"] },
  });
  const paidThisMonth = await Payment.find({
    pg: { $in: pgIds }, status: { $in: ["paid", "partially_paid"] },
    month: now.getMonth() + 1, year: now.getFullYear(),
  });
  const revenue = paidThisMonth.reduce((s, p) => s + (p.amountPaid || (p.status === "paid" ? p.amount : 0)), 0);
  const [overdue = { count: 0, amount: 0 }] = await Payment.aggregate([
    { $match: { pg: { $in: pgIds }, status: { $in: ["pending", "partially_paid", "rejected"] }, dueDate: { $lt: now } } },
    { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: { $subtract: ["$amount", { $ifNull: ["$amountPaid", 0] }] } } } },
  ]);
  const stats = {
    totalPGs: pgs.length, totalRooms: rooms.length, totalResidents,
    pendingPayments, openComplaints, occupancyPct, revenue,
    overdueCount: overdue.count, overdueAmount: overdue.amount,
  };
  res.json(stats);
});

const getOwnerRevenueTrend = asyncHandler(async (req, res) => {
  const pgs = await PG.find({ owner: req.user._id });
  const pgIds = pgs.map((p) => p._id);

  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ month: d.getMonth() + 1, year: d.getFullYear() });
  }

  const trend = await Promise.all(
    months.map(async ({ month, year }) => {
      const payments = await Payment.find({ pg: { $in: pgIds }, month, year });
      const collected = payments.reduce((s, p) => s + (p.amountPaid || (p.status === "paid" ? p.amount : 0)), 0);
      const pending = payments.reduce((s, p) => s + Math.max(0, p.amount - (p.amountPaid || 0)), 0);
      return { month, year, collected, pending };
    })
  );

  res.json(trend);
});

module.exports = {
  createPG, getAllPGs, getCities, getOwnerPGs, getPGById, updatePG, archivePG, deletePG,
  uploadPGImages, deletePGImage, getOwnerStats, getOwnerRevenueTrend,
};
