const User = require("../models/User");
const bcrypt = require("bcryptjs");
const generateToken = require("../utils/generateToken");
const { issueRefreshToken, rotateRefreshToken, revokeRefreshToken, revokeAllForUser } = require("../utils/refreshToken");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");

const formatUser = (user, token, refreshToken) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  emergencyContact: user.emergencyContact,
  emergencyPhone: user.emergencyPhone,
  idProofType: user.idProofType,
  idProofNumber: user.idProofNumber,
  photoUrl: user.photoUrl,
  idProofUrl: user.idProofUrl,
  rentalAgreementUrl: user.rentalAgreementUrl,
  policeVerificationUrl: user.policeVerificationUrl,
  businessName: user.businessName,
  logoUrl: user.logoUrl,
  upiId: user.upiId,
  bankDetails: user.bankDetails,
  gstNumber: user.gstNumber,
  theme: user.theme,
  assignedPG: user.assignedPG,
  assignedRoom: user.assignedRoom,
  isVerified: user.isVerified,
  documents: user.documents || [],
  token,
  refreshToken,
});

// Issues a short-lived access token + long-lived refresh token for a
// freshly authenticated user. Shared by every login-equivalent flow below.
const issueSession = async (user) => {
  const refreshToken = await issueRefreshToken(user._id);
  return formatUser(user, generateToken(user._id), refreshToken);
};

// Accounts are verified immediately on signup (no email verification step).
const signup = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  logger.info(`[SIGNUP] Attempt: ${email} ${role}`);

  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) {
    if (exists.invitedByOwner && !exists.password) {
      const hashed = await bcrypt.hash(password, 10);
      exists.name = name;
      exists.password = hashed;
      exists.role = "resident";
      exists.isVerified = true;
      await exists.save();
      logger.info(`[SIGNUP] Invited resident account activated: ${email}`);
      const populated = await User.findById(exists._id)
        .populate("assignedPG", "name address city")
        .populate("assignedRoom", "roomNumber rent");
      return res.status(201).json(await issueSession(populated));
    }
    throw new AppError("User already exists", 400);
  }

  const hashed = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password: hashed,
    role,
    isVerified: true,
  });
  logger.info(`[SIGNUP] User created: ${user._id} ${email}`);

  res.status(201).json(await issueSession(user));
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  logger.info(`[LOGIN] Attempt: ${email}`);

  const user = await User.findOne({ email: email.toLowerCase() })
    .populate("assignedPG", "name address city")
    .populate("assignedRoom", "roomNumber rent capacity occupancy");

  if (!user) throw new AppError("Invalid credentials", 400);
  if (!user.isActive) throw new AppError("This account has been deactivated", 403);
  if (!user.password) throw new AppError("This account hasn't been activated yet. Sign up with the same email to set a password.", 400);

  const match = await bcrypt.compare(password, user.password);
  if (!match) throw new AppError("Invalid credentials", 400);

  logger.info(`[LOGIN] Success: ${email} ${user.role}`);
  res.json(await issueSession(user));
});

const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id)
    .select("-password")
    .populate("assignedPG", "name address city amenities contactPhone rules")
    .populate("assignedRoom", "roomNumber rent capacity occupancy floor type");
  res.json(user);
});

const updateProfile = asyncHandler(async (req, res) => {
  const allowed = [
    "name", "phone", "emergencyContact", "emergencyPhone", "address",
    "idProofType", "idProofNumber", "photoUrl", "idProofUrl",
    "rentalAgreementUrl", "policeVerificationUrl",
    "businessName", "logoUrl", "upiId", "bankDetails", "gstNumber",
    "occupation", "college", "company", "theme",
  ];
  const updates = {};
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  });

  // runSetters ensures the idProofNumber encryption setter actually runs on
  // this update path — findByIdAndUpdate skips custom setters by default.
  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true, runSetters: true })
    .select("-password")
    .populate("assignedPG", "name address city")
    .populate("assignedRoom", "roomNumber rent");

  logger.info(`[UPDATE PROFILE] Updated: ${req.user.email}`);
  res.json(user);
});


const addResidentDocument = asyncHandler(async (req, res) => {
  const { type = "other", label = "", url, publicId = "" } = req.body;
  const allowed = ["identity", "address", "rental_agreement", "police_verification", "other"];
  let validCloudUrl = false;
  try { const parsed = new URL(url); validCloudUrl = parsed.protocol === "https:" && (parsed.hostname === "cloudinary.com" || parsed.hostname.endsWith(".cloudinary.com")); } catch { validCloudUrl = false; }
  if (!validCloudUrl || !allowed.includes(type)) throw new AppError("Upload a valid document image and choose a document type", 400);
  const user = await User.findById(req.user._id);
  if (user.role !== "resident") throw new AppError("Only residents can upload tenant documents", 403);
  user.documents.push({ type, label: String(label).slice(0, 120), url, publicId, status: "pending" });
  await user.save();
  res.status(201).json({ message: "Document uploaded for owner review", documents: user.documents });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id);

  if (!user.password) throw new AppError("This account has no password set", 400);
  const match = await bcrypt.compare(currentPassword, user.password);
  if (!match) throw new AppError("Current password is incorrect", 400);

  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
  // A changed password should invalidate any refresh tokens issued before
  // the change — force re-login on every other device/session.
  await revokeAllForUser(user._id);
  logger.info(`[CHANGE PASSWORD] Updated for ${user.email}`);
  res.json({ message: "Password updated successfully" });
});

// Exchanges a valid, unexpired refresh token for a new access token,
// rotating the refresh token in the process.
const refreshAccessToken = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  const result = await rotateRefreshToken(refreshToken);
  if (!result) throw new AppError("Invalid or expired refresh token, please log in again", 401);

  const owner = await User.findById(result.userId).select("isActive");
  if (!owner || owner.isActive === false) {
    await revokeAllForUser(result.userId);
    throw new AppError("This account is no longer active", 401);
  }

  res.json({ token: generateToken(result.userId), refreshToken: result.token });
});

// Best-effort — always returns success even if the token was already
// invalid, since the end state (no valid session) is the same either way.
const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) await revokeRefreshToken(refreshToken);
  res.json({ message: "Logged out" });
});

module.exports = {
  signup,
  login,
  getMe,
  updateProfile,
  addResidentDocument,
  changePassword,
  refreshAccessToken,
  logout,
};