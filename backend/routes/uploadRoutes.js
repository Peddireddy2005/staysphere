const express = require("express");
const router = express.Router();
const { uploadImage } = require("../controllers/uploadController");
const { protect } = require("../middleware/authMiddleware");
const { uploadLimiter } = require("../middleware/rateLimiter");
const upload = require("../middleware/uploadMiddleware");

router.post("/image", protect, uploadLimiter, upload.single("image"), uploadImage);

module.exports = router;
