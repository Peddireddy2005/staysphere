const cron = require("node-cron");
const PG = require("../models/PG");
const Room = require("../models/Room");
const Payment = require("../models/Payment");
const logger = require("../config/logger");
const { notify } = require("./notify");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const generateRentsForAllPGs = async () => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  logger.info(`[CRON] Auto-generating rent for ${month}/${year}`);

  const pgs = await PG.find({ isActive: true });
  let created = 0;

  for (const pg of pgs) {
    const rooms = await Room.find({ pg: pg._id }).populate("residents");
    for (const room of rooms) {
      for (const resident of room.residents) {
        const exists = await Payment.findOne({ resident: resident._id, room: room._id, month, year, type: "rent" });
        if (!exists) {
          const bed = (room.beds || []).find((entry) => entry.resident?.toString() === resident._id.toString());
          const rentAmount = bed?.rent ?? room.rent;
          await Payment.create({
            resident: resident._id, room: room._id, pg: pg._id,
            amount: rentAmount, month, year, dueDate: new Date(year, month - 1, 5), type: "rent",
          });
          created += 1;
          await notify({
            user: resident._id,
            title: "Rent Due",
            message: `Your rent of ₹${rentAmount.toLocaleString()} for ${MONTHS[month - 1]} ${year} is due.`,
            type: "payment",
            link: "/resident/payments",
          });
        }
      }
    }
  }
  logger.info(`[CRON] Auto-generated ${created} rent records`);
};

// Flags rent that is past its due date. Each payment triggers exactly one
// in-app reminder to the resident (and one summary line to the owner).
const notifyOverduePayments = async () => {
  const overdue = await Payment.find({
    status: { $in: ["pending", "partially_paid", "rejected"] },
    dueDate: { $lt: new Date() },
    overdueNotifiedAt: null,
    type: { $in: ["rent", "late_fee"] },
  }).populate("pg", "owner name").limit(2000);

  for (const payment of overdue) {
    const balance = Math.max(0, payment.amount - (payment.amountPaid || 0));
    await notify({
      user: payment.resident,
      title: "Rent overdue",
      message: `₹${balance.toLocaleString("en-IN")} for ${MONTHS[payment.month - 1]} ${payment.year} is past its due date. Please pay at the earliest.`,
      type: "payment",
      link: "/resident/payments",
    });
    payment.overdueNotifiedAt = new Date();
    await payment.save();
  }
  logger.info(`[CRON] Sent ${overdue.length} overdue reminders`);
  return overdue.length;
};

const initCronJobs = () => {
  if (process.env.NODE_ENV === "test") return;
  cron.schedule("0 6 1 * *", () => generateRentsForAllPGs().catch((e) => logger.error(`[CRON] ${e.message}`)));
  cron.schedule("0 9 * * *", () => notifyOverduePayments().catch((e) => logger.error(`[CRON] ${e.message}`)));
  logger.info("[CRON] Scheduled jobs initialized");
};

module.exports = { initCronJobs, generateRentsForAllPGs, notifyOverduePayments };