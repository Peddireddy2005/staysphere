const mongoose = require("mongoose");
const Room = require("../models/Room");
const PG = require("../models/PG");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");
const { notify } = require("../utils/notify");
const { logActivity } = require("../utils/activityLog");
const { chargeResidentOnJoin } = require("../utils/chargeOnJoin");

const recalcRentRange = async (pgId) => {
  const allRooms = await Room.find({ pg: pgId });
  if (allRooms.length === 0) {
    await PG.findByIdAndUpdate(pgId, { rentRange: { min: 0, max: 0 } });
    return;
  }
  const rents = allRooms.map((r) => r.rent);
  await PG.findByIdAndUpdate(pgId, { rentRange: { min: Math.min(...rents), max: Math.max(...rents) } });
};

const createRoom = asyncHandler(async (req, res) => {
  const { pgId } = req.params;
  const pg = await PG.findById(pgId);
  if (!pg) throw new AppError("PG not found", 404);
  if (pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);

  const capacity = Number(req.body.capacity);
  const beds = Array.from({ length: capacity }, (_, index) => ({
    bedNumber: String(index + 1), status: "available", resident: null,
    rent: Number(req.body.rent), depositAmount: Number(req.body.depositAmount || 0),
  }));
  const { roomNumber, rent, depositAmount, floor, type } = req.body;
  const duplicate = await Room.exists({ pg: pgId, roomNumber: String(roomNumber).trim() });
  if (duplicate) throw new AppError(`Room ${roomNumber} already exists in this PG`, 400);
  const room = await Room.create({ roomNumber: String(roomNumber).trim(), capacity, rent, depositAmount, floor, type, pg: pgId, occupancy: 0, beds });
  logger.info(`[CREATE ROOM] ${room.roomNumber}`);

  await recalcRentRange(pgId);
  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Room Created", entityType: "Room", entityId: room._id, details: `${pg.name} — Room ${room.roomNumber}` });
  res.status(201).json(room);
});

const updateRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.roomId).populate("pg");
  if (!room) throw new AppError("Room not found", 404);
  if (room.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);

  const { roomNumber, capacity, rent, depositAmount, floor, type, status, beds: requestedBeds } = req.body;
  if (capacity !== undefined && Number(capacity) < room.occupancy) {
    throw new AppError(`Capacity can't be less than current occupancy (${room.occupancy})`, 400);
  }

  Object.assign(room, {
    ...(roomNumber !== undefined && { roomNumber }),
    ...(capacity !== undefined && { capacity }),
    ...(rent !== undefined && { rent }),
    ...(depositAmount !== undefined && { depositAmount }),
    ...(floor !== undefined && { floor }),
    ...(type !== undefined && { type }),
    ...(status !== undefined && { status }),
  });
  if (!room.beds || room.beds.length === 0) {
    room.beds = Array.from({ length: room.capacity }, (_, index) => ({
      bedNumber: String(index + 1), resident: room.residents[index] || null,
      status: room.residents[index] ? "occupied" : "available",
      rent: room.rent, depositAmount: room.depositAmount,
    }));
  }
  if (capacity !== undefined) {
    const currentBeds = room.beds || [];
    const occupiedBeds = currentBeds.filter((bed) => bed.resident || bed.status === "occupied");
    if (Number(capacity) < occupiedBeds.length) throw new AppError("Capacity cannot be lower than occupied beds", 400);
    const nextBeds = [...currentBeds];
    while (nextBeds.length < Number(capacity)) nextBeds.push({ bedNumber: String(nextBeds.length + 1), status: "available", rent: room.rent, depositAmount: room.depositAmount });
    while (nextBeds.length > Number(capacity)) {
      const removable = nextBeds.findIndex((bed) => !bed.resident && bed.status !== "occupied");
      if (removable < 0) break;
      nextBeds.splice(removable, 1);
    }
    room.beds = nextBeds.map((bed, index) => ({ ...(bed.toObject ? bed.toObject() : bed), bedNumber: String(index + 1) }));
  }
  if (Array.isArray(requestedBeds)) {
    for (const requested of requestedBeds) {
      const bed = room.beds.find((entry) => entry.bedNumber === String(requested.bedNumber));
      if (!bed) continue;
      if (requested.rent !== undefined) {
        const value = Number(requested.rent);
        if (!Number.isFinite(value) || value < 0) throw new AppError(`Invalid rent for bed ${bed.bedNumber}`, 400);
        bed.rent = value;
      }
      if (requested.depositAmount !== undefined) {
        const value = Number(requested.depositAmount);
        if (!Number.isFinite(value) || value < 0) throw new AppError(`Invalid deposit for bed ${bed.bedNumber}`, 400);
        bed.depositAmount = value;
      }
    }
  }
  await room.save();
  await recalcRentRange(room.pg._id);

  logger.info(`[UPDATE ROOM] ${room.roomNumber}`);
  res.json(room);
});

const getRoomsByPG = asyncHandler(async (req, res) => {
  const rooms = await Room.find({ pg: req.params.pgId });
  const isOwner = req.user?.role === "owner" && await PG.exists({ _id: req.params.pgId, owner: req.user._id });
  if (isOwner) {
    await Room.populate(rooms, [
      { path: "residents", select: "name email phone photoUrl isVerified invitedByOwner vacateNotice" },
      { path: "beds.resident", select: "name email phone photoUrl" },
    ]);
    return res.json(rooms);
  }
  // Public PG listings only need occupancy and bed availability, never resident identity.
  const publicRooms = rooms.map((room) => {
    const data = room.toObject();
    delete data.residents;
    data.beds = (data.beds || []).map(({ resident, ...bed }) => ({ ...bed, resident: null }));
    return data;
  });
  res.json(publicRooms);
});

// Owner: allocate a resident (existing or guest) to a room. Wrapped in a
// transaction — creating/finding the resident, updating the room, updating
// the user's assignment, and charging rent/deposit either all commit
// together or none do. Notifications/activity log fire only after a
// successful commit.
const allocateResident = asyncHandler(async (req, res) => {
  const { residentEmail, residentName } = req.body;

  const session = await mongoose.startSession();
  let resultRoom;
  let resultResident;
  let resultPG;

  try {
    await session.withTransaction(async () => {
      let resident = await User.findOne({ email: residentEmail.toLowerCase() }).session(session);

      if (!resident) {
        if (!residentName) {
          throw new AppError("Resident not found. Please provide their name to add them as a guest.", 400);
        }
        const [created] = await User.create(
          [
            {
              name: residentName,
              email: residentEmail.toLowerCase(),
              password: "",
              role: "resident",
              isVerified: false,
              invitedByOwner: true,
            },
          ],
          { session }
        );
        resident = created;
        logger.info(`[ALLOCATE] Guest account created: ${resident._id}`);
      } else if (resident.role !== "resident") {
        throw new AppError("This email belongs to an owner account", 400);
      }

      if (resident.assignedRoom) throw new AppError("Resident is already assigned to a room", 400);

      const room = await Room.findById(req.params.roomId).populate("pg").session(session);
      if (!room) throw new AppError("Room not found", 404);
      if (room.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
      if (room.status === "maintenance") throw new AppError("This room is under maintenance", 400);
      if (room.occupancy >= room.capacity) throw new AppError("Room is full", 400);

      if (!room.beds || room.beds.length === 0) {
        room.beds = Array.from({ length: room.capacity }, (_, index) => ({
          bedNumber: String(index + 1),
          resident: room.residents[index] || null,
          status: room.residents[index] ? "occupied" : "available",
        }));
      }
      const availableBed = room.beds.find((bed) => !bed.resident && bed.status === "available");
      if (!availableBed) throw new AppError("No vacant bed is available in this room", 400);
      availableBed.resident = resident._id;
      availableBed.status = "occupied";
      room.residents.push(resident._id);
      room.occupancy += 1;
      if (room.occupancy >= room.capacity) room.status = "occupied";
      await room.save({ session });

      await User.findByIdAndUpdate(
        resident._id,
        {
          assignedPG: room.pg._id,
          assignedRoom: room._id,
          moveInDate: new Date(),
          moveOutDate: null,
          vacateNotice: { requested: false, noticeGivenAt: null, plannedDate: null },
        },
        { session }
      );

      await chargeResidentOnJoin({ resident, room, pg: room.pg, ownerId: req.user._id, session });

      resultRoom = room;
      resultResident = resident;
      resultPG = room.pg;
    });
  } finally {
    session.endSession();
  }

  await notify({
    user: resultResident._id,
    title: "Room Assigned",
    message: `You've been assigned to Room ${resultRoom.roomNumber} at ${resultPG.name}.`,
    type: "allocation",
    link: "/resident/room",
  });

  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Resident Added", entityType: "Room", entityId: resultRoom._id, details: `${resultResident.email} -> Room ${resultRoom.roomNumber}` });

  logger.info(`[ALLOCATE] Done. Room: ${resultRoom.roomNumber} Resident: ${resultResident.email}`);
  const populated = await Room.findById(resultRoom._id)
    .populate("residents", "name email phone photoUrl isVerified invitedByOwner vacateNotice")
    .populate("beds.resident", "name email phone photoUrl");
  res.json(populated);
});

// Owner: vacate a resident from a room. Unlike a hard "remove", this
// preserves the resident's stay on lastPG/lastRoom so a separate
// "Vacated Residents" list can still show their details afterwards.
// Wrapped in a transaction — the room update and the user's
// assignment/history update commit or roll back together.
const vacateResident = asyncHandler(async (req, res) => {
  const { residentId } = req.body;

  const session = await mongoose.startSession();
  let resultRoom;

  try {
    await session.withTransaction(async () => {
      const room = await Room.findById(req.params.roomId).populate("pg").session(session);
      if (!room) throw new AppError("Room not found", 404);
      if (room.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);

      if (!room.residents.some((r) => r.toString() === String(residentId))) {
        throw new AppError("This resident is not assigned to this room", 400);
      }
      room.residents = room.residents.filter((r) => r.toString() !== residentId);
      const assignedBed = (room.beds || []).find((bed) => bed.resident?.toString() === residentId);
      if (assignedBed) { assignedBed.resident = null; assignedBed.status = "available"; }
      room.occupancy = Math.max(0, room.occupancy - 1);
      if (room.occupancy < room.capacity) room.status = "available";
      await room.save({ session });

      await User.findByIdAndUpdate(
        residentId,
        {
          lastPG: room.pg._id,
          lastRoom: room._id,
          assignedPG: null,
          assignedRoom: null,
          moveOutDate: new Date(),
          vacateNotice: { requested: false, noticeGivenAt: null, plannedDate: null },
        },
        { session }
      );

      resultRoom = room;
    });
  } finally {
    session.endSession();
  }

  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Resident Vacated", entityType: "Room", entityId: resultRoom._id, details: `Room ${resultRoom.roomNumber}` });

  const populated = await Room.findById(resultRoom._id)
    .populate("residents", "name email phone photoUrl isVerified invitedByOwner vacateNotice")
    .populate("beds.resident", "name email phone photoUrl");
  res.json(populated);
});

// Resident: give notice they intend to vacate. Must be at least 30 days out.
const submitVacateNotice = asyncHandler(async (req, res) => {
  const { plannedDate } = req.body;
  const user = await User.findById(req.user._id);
  if (!user.assignedRoom) throw new AppError("You are not currently assigned to a room", 400);
  if (!plannedDate) throw new AppError("Please provide a planned move-out date", 400);

  const planned = new Date(plannedDate);
  const minDate = new Date();
  minDate.setHours(0, 0, 0, 0);
  minDate.setDate(minDate.getDate() + 30);

  if (isNaN(planned.getTime()) || planned < minDate) {
    throw new AppError("Vacate notice must be given at least 30 days in advance", 400);
  }

  user.vacateNotice = { requested: true, noticeGivenAt: new Date(), plannedDate: planned };
  await user.save();

  const room = await Room.findById(user.assignedRoom).populate("pg");
  if (room?.pg) {
    await notify({
      user: room.pg.owner,
      title: "Vacate Notice",
      message: `${user.name} plans to vacate Room ${room.roomNumber} on ${planned.toLocaleDateString()}.`,
      type: "system",
      link: "/owner/pg/" + room.pg._id,
    });
    await logActivity({ owner: room.pg.owner, actor: user._id, action: "Vacate Notice Given", entityType: "Room", entityId: room._id, details: `${user.email} — planned ${planned.toDateString()}` });
  }

  res.json({ message: "Vacate notice submitted", vacateNotice: user.vacateNotice });
});

const cancelVacateNotice = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  user.vacateNotice = { requested: false, noticeGivenAt: null, plannedDate: null };
  await user.save();
  res.json({ message: "Vacate notice cancelled" });
});

const getOwnerVacateRequests = asyncHandler(async (req, res) => {
  const pgs = await PG.find({ owner: req.user._id });
  const pgIds = pgs.map((p) => p._id);
  const residents = await User.find({ role: "resident", assignedPG: { $in: pgIds }, "vacateNotice.requested": true })
    .select("name email phone photoUrl assignedPG assignedRoom vacateNotice")
    .populate("assignedPG", "name")
    .populate("assignedRoom", "roomNumber");
  res.json(residents);
});

// Includes the resident's personal/ID details now, not just name/contact —
// so the "Vacated Residents" list can link through to a full profile.
const getOwnerVacatedResidents = asyncHandler(async (req, res) => {
  const pgs = await PG.find({ owner: req.user._id });
  const pgIds = pgs.map((p) => p._id);
  const residents = await User.find({ role: "resident", lastPG: { $in: pgIds }, moveOutDate: { $ne: null } })
    .select(
      "name email phone photoUrl lastPG lastRoom moveInDate moveOutDate " +
      "emergencyContact emergencyPhone address occupation college company " +
      "idProofType idProofNumber idProofUrl isVerified"
    )
    .populate("lastPG", "name city")
    .populate("lastRoom", "roomNumber")
    .sort({ moveOutDate: -1 });
  res.json(residents);
});

const getMyRoom = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user.assignedRoom) throw new AppError("No room assigned", 404);

  const room = await Room.findById(user.assignedRoom)
    .populate("residents", "name email phone photoUrl isVerified")
    .populate("beds.resident", "name email")
    .populate("pg", "name address city amenities contactPhone rules");

  res.json(room);
});

// Owner: full profile for a resident, including vacated/past residents.
// Fixed authorization bug — previously, if `assignedPG` was null (true for
// EVERY vacated or never-assigned resident), the ownership check silently
// short-circuited and let any owner view any such resident's full profile.
// Now checks both current (assignedPG) and past (lastPG) association.
const getResidentProfile = asyncHandler(async (req, res) => {
  const resident = await User.findById(req.params.residentId)
    .select("-password")
    .populate("assignedPG", "name city")
    .populate("assignedRoom", "roomNumber")
    .populate("lastPG", "name city")
    .populate("lastRoom", "roomNumber");

  if (!resident) throw new AppError("Resident not found", 404);
  if (resident.role !== "resident") throw new AppError("Not a resident", 400);

  const ownerPGs = await PG.find({ owner: req.user._id });
  const ownerPGIds = ownerPGs.map((p) => p._id.toString());

  const currentPGId = resident.assignedPG?._id?.toString();
  const pastPGId = resident.lastPG?._id?.toString();
  const belongsToOwner =
    (currentPGId && ownerPGIds.includes(currentPGId)) ||
    (pastPGId && ownerPGIds.includes(pastPGId));

  if (!belongsToOwner) {
    throw new AppError("This resident is not in your PG", 403);
  }

  res.json(resident);
});

const deleteRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.roomId).populate("pg", "owner");
  if (!room) throw new AppError("Room not found", 404);
  if (!room.pg || room.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (room.occupancy > 0) throw new AppError("Remove residents first", 400);

  const pgId = room.pg._id;
  await room.deleteOne();
  await recalcRentRange(pgId);

  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Room Deleted", entityType: "Room", entityId: room._id, details: `Room ${room.roomNumber}` });
  res.json({ message: "Room deleted" });
});

module.exports = {
  createRoom, updateRoom, getRoomsByPG, allocateResident, vacateResident,
  getMyRoom, getResidentProfile, deleteRoom,
  submitVacateNotice, cancelVacateNotice, getOwnerVacateRequests, getOwnerVacatedResidents,
};