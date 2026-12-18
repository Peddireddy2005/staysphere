const QRCode = require("qrcode");
const PDFDocument = require("pdfkit");
const Payment = require("../models/Payment");
const Room = require("../models/Room");
const PG = require("../models/PG");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");
const { notify } = require("../utils/notify");
const { logActivity } = require("../utils/activityLog");
const { uploadBuffer } = require("../config/cloudinary");
const { assertPGOwner } = require("../utils/ownership");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const generateMonthlyRents = asyncHandler(async (req, res) => {
  const { pgId } = req.params;
  const { month, year } = req.body;
  logger.info(`[GENERATE RENTS] PG: ${pgId} Period: ${month}/${year}`);

  const pg = await PG.findById(pgId);
  if (!pg) throw new AppError("PG not found", 404);
  if (pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);

  const rooms = await Room.find({ pg: pgId }).populate("residents");
  const payments = [];
  const dueDate = new Date(year, month - 1, 5);

  // One query for every rent record that already exists this period, instead
  // of one query per resident. Filtered by type "rent" so a one-time deposit
  // charge created on move-in day never blocks that month's rent record.
  const existing = await Payment.find({ pg: pgId, month, year, type: "rent" }).select("resident room");
  const existingKeys = new Set(existing.map((p) => `${p.resident}:${p.room}`));

  for (const room of rooms) {
    for (const resident of room.residents) {
      const exists = existingKeys.has(`${resident._id}:${room._id}`);
      if (!exists) {
        const bed = (room.beds || []).find((entry) => entry.resident?.toString() === resident._id.toString());
        payments.push({
          resident: resident._id, room: room._id, pg: pgId,
          amount: bed?.rent ?? room.rent, month, year, dueDate, type: "rent",
        });
      }
    }
  }

  if (payments.length > 0) {
    const created = await Payment.insertMany(payments);
    await Promise.all(
      created.map((p) =>
        notify({
          user: p.resident,
          title: "Rent Due",
          message: `Your rent of ₹${p.amount.toLocaleString("en-IN")} for ${MONTHS[month - 1]} ${year} is due.`,
          type: "payment",
          link: "/resident/payments",
        })
      )
    );
  }

  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Rent Generated", entityType: "Payment", details: `${MONTHS[month - 1]} ${year} — ${payments.length} records` });

  logger.info(`[GENERATE RENTS] Created: ${payments.length} records`);
  res.json({ message: "Monthly rents generated", count: payments.length });
});

// --- Resident: payment method picker ---------------------------------------

// Returns which methods this owner accepts and (if UPI
// is enabled) the owner's UPI ID + an auto-generated QR code. UPI is offered
// as a method whenever the owner has enabled it — even if they haven't set a
// UPI ID yet — so a resident who paid the owner directly can still submit
// proof; the QR/ID block just won't render in that case.
const getPaymentOptions = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate({ path: "pg", populate: { path: "owner", select: "name businessName upiId paymentMethodsEnabled" } });
  if (!payment) throw new AppError("Payment record not found", 404);
  if (payment.resident.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (payment.status === "paid") throw new AppError("This rent has already been paid", 400);

  const owner = payment.pg.owner;
  const enabled = owner.paymentMethodsEnabled || { upi: true, cash: true };
  const balanceDue = Math.max(0, payment.amount - (payment.amountPaid || 0));

  let upi = null;
  if (enabled.upi && owner.upiId) {
    const payeeName = encodeURIComponent(owner.businessName || owner.name || "StaySphere");
    const upiLink = `upi://pay?pa=${encodeURIComponent(owner.upiId)}&pn=${payeeName}&am=${balanceDue}&cu=INR`;
    const qrDataUrl = await QRCode.toDataURL(upiLink);
    upi = { upiId: owner.upiId, ownerName: owner.businessName || owner.name, qrDataUrl, upiLink };
  }

  res.json({
    amount: balanceDue,
    totalAmount: payment.amount,
    amountPaid: payment.amountPaid || 0,
    methods: {
      upi: Boolean(enabled.upi),
      cash: Boolean(enabled.cash),
    },
    upi,
  });
});

// --- Direct UPI (resident uploads proof, owner approves) --------

const submitUpiPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate("pg");
  if (!payment) throw new AppError("Payment record not found", 404);
  if (payment.resident.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (payment.status === "paid") throw new AppError("This rent has already been paid", 400);
  if (!req.file) throw new AppError("A payment screenshot is required", 400);

  const balanceDue = Math.max(0, payment.amount - (payment.amountPaid || 0));
  const claimedAmount = req.body.amount ? Number(req.body.amount) : balanceDue;
  if (!Number.isFinite(claimedAmount) || claimedAmount <= 0 || claimedAmount > balanceDue) throw new AppError("Enter an amount up to the outstanding balance", 400);
  const { url, publicId } = await uploadBuffer(req.file.buffer, "smart-pg/payment-proofs");
  payment.status = "pending_approval";
  payment.claimedAmount = claimedAmount;
  payment.paymentMethod = "upi";
  payment.upiScreenshotUrl = url;
  payment.upiScreenshotPublicId = publicId;
  payment.upiTransactionId = req.body.transactionId || "";
  payment.note = req.body.notes || "";
  await payment.save();

  const resident = await User.findById(req.user._id);
  await notify({
    user: payment.pg.owner,
    title: "UPI Payment Awaiting Approval",
    message: `${resident.name} submitted a UPI payment of ₹${claimedAmount.toLocaleString("en-IN")} for ${MONTHS[payment.month - 1]} ${payment.year}.`,
    type: "payment",
    link: "/owner/payments",
  });

  logger.info(`[UPI SUBMIT] ${payment._id} by ${resident.email}`);
  res.json(payment);
});

// --- Method 3: Cash (resident claims, owner approves) ----------------------

const submitCashPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate("pg");
  if (!payment) throw new AppError("Payment record not found", 404);
  if (payment.resident.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (payment.status === "paid") throw new AppError("This rent has already been paid", 400);

  const { amount, date, notes } = req.body;

  const balanceDue = Math.max(0, payment.amount - (payment.amountPaid || 0));
  const claimedAmount = amount ? Number(amount) : balanceDue;
  if (!Number.isFinite(claimedAmount) || claimedAmount <= 0 || claimedAmount > balanceDue) throw new AppError("Enter an amount up to the outstanding balance", 400);
  payment.status = "pending_approval";
  payment.claimedAmount = claimedAmount;
  payment.paymentMethod = "cash";
  payment.cashAmount = claimedAmount;
  payment.cashPaymentDate = date ? new Date(date) : new Date();
  payment.cashNote = notes || "";
  await payment.save();

  const resident = await User.findById(req.user._id);
  await notify({
    user: payment.pg.owner,
    title: "Cash Payment Awaiting Approval",
    message: `${resident.name} claims they paid ₹${payment.cashAmount.toLocaleString("en-IN")} cash for ${MONTHS[payment.month - 1]} ${payment.year}.`,
    type: "payment",
    link: "/owner/payments",
  });

  logger.info(`[CASH SUBMIT] ${payment._id} by ${resident.email}`);
  res.json(payment);
});

// --- Owner: approve / reject a pending UPI or cash request -----------------

const getOwnerPaymentRequests = asyncHandler(async (req, res) => {
  const pgs = await PG.find({ owner: req.user._id });
  const pgIds = pgs.map((p) => p._id);
  const requests = await Payment.find({ pg: { $in: pgIds }, status: "pending_approval" })
    .populate("resident", "name email phone photoUrl")
    .populate("room", "roomNumber")
    .populate("pg", "name")
    .sort({ updatedAt: -1 });
  res.json(requests);
});

const approvePaymentRequest = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate("pg").populate("resident", "name email");
  if (!payment) throw new AppError("Payment record not found", 404);
  if (payment.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (payment.status !== "pending_approval") throw new AppError("This payment is not awaiting approval", 400);

  const verifiedAmount = payment.claimedAmount || payment.cashAmount || Math.max(0, payment.amount - (payment.amountPaid || 0));
  payment.amountPaid = Math.min(payment.amount, (payment.amountPaid || 0) + verifiedAmount);
  payment.claimedAmount = 0;
  payment.status = payment.amountPaid >= payment.amount ? "paid" : "partially_paid";
  payment.paidAt = payment.status === "paid" ? new Date() : null;
  payment.verifiedBy = "owner";
  payment.approvedBy = req.user._id;
  await payment.save();

  await notify({
    user: payment.resident._id,
    title: "Payment Approved",
    message: `Your ${payment.paymentMethod === "cash" ? "cash" : "UPI"} payment of ₹${verifiedAmount.toLocaleString("en-IN")} was approved.`,
    type: "payment",
    link: "/resident/payments",
  });
  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Payment Approved", entityType: "Payment", entityId: payment._id, details: `₹${verifiedAmount} via ${payment.paymentMethod}` });

  res.json(payment);
});

const rejectPaymentRequest = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const payment = await Payment.findById(req.params.id).populate("pg").populate("resident", "name email");
  if (!payment) throw new AppError("Payment record not found", 404);
  if (payment.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (payment.status !== "pending_approval") throw new AppError("This payment is not awaiting approval", 400);

  payment.status = "rejected";
  payment.rejectionReason = reason || "";
  payment.claimedAmount = 0;
  await payment.save();

  await notify({
    user: payment.resident._id,
    title: "Payment Rejected",
    message: `Your ${payment.paymentMethod === "cash" ? "cash" : "UPI"} payment claim was rejected.${reason ? ` Reason: ${reason}` : ""} Please retry.`,
    type: "payment",
    link: "/resident/payments",
  });
  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Payment Rejected", entityType: "Payment", entityId: payment._id, details: reason || "" });

  res.json(payment);
});

// Owner directly marking something as paid outside the resident-initiated
// flow (e.g. cash handed over before this feature existed).
const recordOfflinePayment = asyncHandler(async (req, res) => {
  const { method, note } = req.body;
  const payment = await Payment.findById(req.params.id).populate("pg");
  if (!payment) throw new AppError("Payment record not found", 404);
  if (payment.pg.owner.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);
  if (payment.status === "paid") throw new AppError("Already marked as paid", 400);

  const balanceDue = Math.max(0, payment.amount - (payment.amountPaid || 0));
  const receivedAmount = req.body.amount !== undefined ? Number(req.body.amount) : balanceDue;
  if (!Number.isFinite(receivedAmount) || receivedAmount <= 0 || receivedAmount > balanceDue) throw new AppError("Enter an amount up to the outstanding balance", 400);
  payment.amountPaid = Math.min(payment.amount, (payment.amountPaid || 0) + receivedAmount);
  payment.status = payment.amountPaid >= payment.amount ? "paid" : "partially_paid";
  payment.paidAt = payment.status === "paid" ? new Date() : null;
  payment.paymentMethod = method && ["cash", "upi", "bank_transfer"].includes(method) ? method : "cash";
  payment.claimedAmount = 0;
  payment.verifiedBy = "owner";
  payment.note = note || payment.note;
  payment.recordedBy = req.user._id;
  await payment.save();

  await logActivity({ owner: req.user._id, actor: req.user._id, action: "Payment Received", entityType: "Payment", entityId: payment._id, details: `₹${receivedAmount} received via ${payment.paymentMethod} (recorded by owner)` });

  logger.info(`[OFFLINE PAYMENT] Recorded by ${req.user.email} for ${payment._id}`);
  res.json(payment);
});

const getMyPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ resident: req.user._id })
    .populate("room", "roomNumber")
    .populate("pg", "name address")
    .sort({ year: -1, month: -1 });
  res.json(payments);
});

const getPGPayments = asyncHandler(async (req, res) => {
  const { month, year } = req.query;
  await assertPGOwner(req.params.pgId, req.user._id);
  const filter = { pg: req.params.pgId };
  if (month) filter.month = Number(month);
  if (year) filter.year = Number(year);

  const payments = await Payment.find(filter)
    .populate("resident", "name email phone photoUrl")
    .populate("room", "roomNumber")
    .sort({ year: -1, month: -1 });
  res.json(payments);
});

const getOwnerPaymentSummary = asyncHandler(async (req, res) => {
  const now = new Date();
  const month = Number(req.query.month) || now.getMonth() + 1;
  const year = Number(req.query.year) || now.getFullYear();

  const pgs = await PG.find({ owner: req.user._id });
  const pgIds = pgs.map((p) => p._id);

  const payments = await Payment.find({ pg: { $in: pgIds }, month, year })
    .populate("resident", "name email photoUrl")
    .populate("room", "roomNumber")
    .populate("pg", "name");

  const totalPaid = payments.reduce((s, p) => s + (p.amountPaid || (p.status === "paid" ? p.amount : 0)), 0);
  const totalPending = payments.reduce((s, p) => s + Math.max(0, p.amount - (p.amountPaid || 0)), 0);

  res.json({ payments, totalPaid, totalPending, month, year });
});

// --- Owner: payment settings (spec: "Owner Payment Settings") --------------

const getPaymentSettings = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("upiId businessName paymentMethodsEnabled");
  let qrDataUrl = null;
  if (user.upiId) {
    const upiLink = `upi://pay?pa=${encodeURIComponent(user.upiId)}&pn=${encodeURIComponent(user.businessName || req.user.name)}&cu=INR`;
    qrDataUrl = await QRCode.toDataURL(upiLink);
  }
  res.json({ upiId: user.upiId, paymentMethodsEnabled: user.paymentMethodsEnabled, qrDataUrl });
});

const updatePaymentSettings = asyncHandler(async (req, res) => {
  const { upiId, upi, cash } = req.body;
  const update = {};
  if (upiId !== undefined) update.upiId = upiId;
  if (upi !== undefined || cash !== undefined) {
    const current = await User.findById(req.user._id).select("paymentMethodsEnabled");
    update.paymentMethodsEnabled = {
      upi: upi !== undefined ? upi : current.paymentMethodsEnabled?.upi ?? true,
      cash: cash !== undefined ? cash : current.paymentMethodsEnabled?.cash ?? true,
    };
  }
  const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select("upiId businessName paymentMethodsEnabled");
  res.json(user);
});

// --- Receipt / invoice PDF --------------------------------------------------
//
// Redesigned to actually look like a receipt: a dark branded header block,
// a clear "PAID" stamp, a two-column details grid instead of a stacked list
// of `Label: value` lines, an amount panel that pops, and a perforated-stub
// footer that echoes the ledger-stub motif used elsewhere in the app
// (see .stub-edge in index.css / the Home page hero mock).

const INK = "#1F2822";
const PAPER = "#FBFAF5";
const BRAND = "#B8823C";
const SAGE = "#33634A";
const MUTED = "#6B756E";
const BORDER = "#DAD4C4";

const drawReceiptHeader = (doc, { statusLabel = "PAID", statusColor = SAGE }) => {
  const pageWidth = doc.page.width;

  // Dark header bar
  doc.rect(0, 0, pageWidth, 92).fill(INK);

  doc.fillColor(PAPER).fontSize(22).font("Helvetica-Bold").text("StaySphere", 50, 30);
  doc.fillColor("#B9C2BC").fontSize(9).font("Helvetica").text("Paying-guest management", 50, 56);

  // Status stamp, top-right
  const stampWidth = 90;
  const stampX = pageWidth - 50 - stampWidth;
  doc.roundedRect(stampX, 28, stampWidth, 28, 6).lineWidth(1.4).strokeColor(statusColor).stroke();
  doc.fillColor(statusColor).fontSize(12).font("Helvetica-Bold")
    .text(statusLabel, stampX, 36, { width: stampWidth, align: "center" });

  doc.y = 92;
};

const drawKeyValueGrid = (doc, rows, startY) => {
  const colWidth = 250;
  const leftX = 50;
  const rightX = 50 + colWidth + 20;
  let leftY = startY;
  let rightY = startY;

  rows.forEach(([label, value], i) => {
    const isLeft = i % 2 === 0;
    const x = isLeft ? leftX : rightX;
    const y = isLeft ? leftY : rightY;

    doc.fillColor(MUTED).fontSize(8).font("Helvetica-Bold")
      .text(label.toUpperCase(), x, y, { width: colWidth, characterSpacing: 0.4 });
    doc.fillColor("#1A211C").fontSize(11).font("Helvetica")
      .text(value || "—", x, y + 12, { width: colWidth });

    const rowHeight = 40;
    if (isLeft) leftY += rowHeight; else rightY += rowHeight;
  });

  return Math.max(leftY, rightY);
};

const getInvoice = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id)
    .populate("pg", "name address city")
    .populate("room", "roomNumber")
    .populate("resident", "name email")
    .populate("approvedBy", "name");

  if (!payment) throw new AppError("Payment record not found", 404);

  const isResident = payment.resident._id.toString() === req.user._id.toString();
  const pg = await PG.findById(payment.pg._id);
  const isOwner = Boolean(pg) && pg.owner.toString() === req.user._id.toString();
  if (!isResident && !isOwner) throw new AppError("Not authorized", 403);
  if (payment.status !== "paid") throw new AppError("Invoice is only available for paid rent", 400);

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=receipt_${payment._id}.pdf`);

  const doc = new PDFDocument({ size: "A4", margin: 0 });
  doc.pipe(res);

  drawReceiptHeader(doc, { statusLabel: "✓ PAID", statusColor: SAGE });

  // Receipt title + subtitle
  doc.fillColor("#1A211C").fontSize(18).font("Helvetica-Bold")
    .text("Rent Payment Receipt", 50, 116);
  doc.fillColor(MUTED).fontSize(10).font("Helvetica")
    .text(`${MONTHS[payment.month - 1]} ${payment.year} · Receipt #${payment._id}`, 50, 140);

  doc.moveTo(50, 165).lineTo(doc.page.width - 50, 165).lineWidth(1).strokeColor(BORDER).stroke();

  // Two-column details grid
  const rows = [
    ["PG", payment.pg.name],
    ["Room", payment.room ? `Room ${payment.room.roomNumber}` : "—"],
    ["Resident", payment.resident.name],
    ["Email", payment.resident.email],
    ["Date Paid", payment.paidAt ? new Date(payment.paidAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"],
    ["Payment Method", payment.paymentMethod ? payment.paymentMethod.replace("_", " ").toUpperCase() : "—"],
    ["Verified", payment.approvedBy ? `By owner — ${payment.approvedBy.name}` : "By owner"],
    ["UPI Transaction ID", payment.upiTransactionId || "—"],
  ];
  const afterGridY = drawKeyValueGrid(doc, rows, 185);

  // Amount panel
  const panelY = afterGridY + 15;
  const panelHeight = 70;
  doc.roundedRect(50, panelY, doc.page.width - 100, panelHeight, 8).fill("#EEF4EF");
  doc.roundedRect(50, panelY, doc.page.width - 100, panelHeight, 8).lineWidth(1).strokeColor("#C6DBC9").stroke();

  doc.fillColor(SAGE).fontSize(9).font("Helvetica-Bold")
    .text("AMOUNT PAID", 70, panelY + 16, { characterSpacing: 0.5 });
  doc.fillColor("#1A211C").fontSize(28).font("Helvetica-Bold")
    .text(`Rs. ${payment.amount.toLocaleString("en-IN")}`, 70, panelY + 30);

  // Perforated stub footer
  const footerY = panelY + panelHeight + 40;
  doc.save();
  doc.dash(3, { space: 3 }).moveTo(50, footerY).lineTo(doc.page.width - 50, footerY).lineWidth(1).strokeColor(BORDER).stroke();
  doc.undash();
  doc.restore();

  doc.fillColor(MUTED).fontSize(8).font("Helvetica")
    .text("This is a system-generated receipt and does not require a signature.", 50, footerY + 14);
  doc.fillColor(BRAND).fontSize(8).font("Helvetica-Bold")
    .text("StaySphere", 50, footerY + 28);

  doc.end();
});

module.exports = {
  generateMonthlyRents,
  getPaymentOptions,
  submitUpiPayment,
  submitCashPayment,
  getOwnerPaymentRequests,
  approvePaymentRequest,
  rejectPaymentRequest,
  recordOfflinePayment,
  getMyPayments,
  getPGPayments,
  getOwnerPaymentSummary,
  getPaymentSettings,
  updatePaymentSettings,
  getInvoice,
};