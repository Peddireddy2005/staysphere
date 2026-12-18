const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { ownerOnly } = require("../middleware/ownerMiddleware");
const ops = require("../controllers/operationsController");

router.use(protect);

router.post("/visitors", ops.createVisitor);
router.get("/visitors/:pgId", ownerOnly, ops.listVisitors);
router.get("/visitors", ops.listVisitors);
router.put("/visitors/:id", ownerOnly, ops.updateVisitor);

router.post("/inventory/:pgId", ownerOnly, ops.createInventoryItem);
router.get("/inventory/:pgId", ownerOnly, ops.listInventory);
router.put("/inventory/:id", ownerOnly, ops.updateInventoryItem);
router.post("/inventory/:id/issue", ownerOnly, ops.issueInventoryItem);
router.post("/inventory/:id/return/:issueId", ownerOnly, ops.returnInventoryItem);

router.post("/requests", ops.createTenantRequest);
router.get("/requests/:pgId", ownerOnly, ops.listTenantRequests);
router.get("/requests", ops.listTenantRequests);
router.put("/requests/:id/review", ownerOnly, ops.reviewTenantRequest);

router.post("/utilities/:pgId", ownerOnly, ops.createUtilityCharge);
router.get("/utilities/:pgId", ownerOnly, ops.listUtilityCharges);
router.put("/utilities/:id", ownerOnly, ops.updateUtilityCharge);

router.put("/residents/:residentId/documents/:documentId/review", ownerOnly, ops.reviewResidentDocument);

module.exports = router;
