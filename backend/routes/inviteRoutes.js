const express = require("express");
const router = express.Router();
const { createInvite, getInvite, getInviteByCode, claimInvite } = require("../controllers/inviteController");
const { protect } = require("../middleware/authMiddleware");
const { ownerOnly } = require("../middleware/ownerMiddleware");
const { authLimiter } = require("../middleware/rateLimiter");

router.post("/room/:roomId", protect, ownerOnly, createInvite);
router.get("/code/:code", authLimiter, getInviteByCode);
router.get("/:token", getInvite);
router.post("/:token/claim", protect, claimInvite);

module.exports = router;