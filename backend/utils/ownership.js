const mongoose = require("mongoose");
const PG = require("../models/PG");
const AppError = require("./AppError");

/**
 * Loads a PG and asserts the given user owns it. Used by every route that is
 * scoped by :pgId so one owner can never read or modify another owner's data.
 */
const assertPGOwner = async (pgId, userId) => {
  if (!mongoose.isValidObjectId(pgId)) throw new AppError("Invalid property id", 400);
  const pg = await PG.findById(pgId);
  if (!pg) throw new AppError("PG not found", 404);
  if (pg.owner.toString() !== userId.toString()) throw new AppError("Not authorized", 403);
  return pg;
};

module.exports = { assertPGOwner };
