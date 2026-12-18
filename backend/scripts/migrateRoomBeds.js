require("dotenv").config();
const mongoose = require("mongoose");
const Room = require("../models/Room");

async function migrate() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
  await mongoose.connect(process.env.MONGO_URI);
  const rooms = await Room.find({ $or: [{ beds: { $exists: false } }, { beds: { $size: 0 } }] });
  let changed = 0;
  for (const room of rooms) {
    const residentIds = room.residents || [];
    room.beds = Array.from({ length: room.capacity }, (_, index) => ({
      bedNumber: String(index + 1),
      resident: residentIds[index] || null,
      status: residentIds[index] ? "occupied" : "available",
      rent: room.rent,
      depositAmount: room.depositAmount || 0,
    }));
    await room.save();
    changed += 1;
  }
  console.log(`Bed migration complete. Updated ${changed} room(s).`);
  await mongoose.disconnect();
}

migrate().catch(async (error) => {
  console.error("Bed migration failed:", error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
