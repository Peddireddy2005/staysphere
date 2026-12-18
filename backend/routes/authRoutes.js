const express = require("express");
const router = express.Router();
const {
  signup, login, getMe, updateProfile,
  changePassword, addResidentDocument,
  refreshAccessToken, logout,
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const { authLimiter } = require("../middleware/rateLimiter");
const validate = require("../middleware/validate");
const {
  signupValidator, loginValidator, changePasswordValidator, refreshTokenValidator,
} = require("../utils/validators");

router.post("/signup", authLimiter, signupValidator, validate, signup);
router.post("/login", authLimiter, loginValidator, validate, login);
router.post("/refresh", authLimiter, refreshTokenValidator, validate, refreshAccessToken);
router.post("/logout", authLimiter, logout);

router.get("/me", protect, getMe);
router.put("/profile", protect, updateProfile);
router.post("/documents", protect, addResidentDocument);
router.put("/change-password", protect, changePasswordValidator, validate, changePassword);

module.exports = router;