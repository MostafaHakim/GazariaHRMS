const express = require("express");
const { authorize } = require("../middleware/authMiddleware");
const c = require("../controllers/marketingController");

const router = express.Router();

// দেখতে পারবে: ADMIN, MARKETING, ACCOUNTS | লিখতে পারবে: ADMIN, MARKETING (HR ঢুকতে পারবে না)
const canView = authorize("ADMIN", "MARKETING", "ACCOUNTS");
const canEdit = authorize("ADMIN", "MARKETING");
const adminOnly = authorize("ADMIN"); // চালান সংশোধন শুধু অ্যাডমিন

router.get("/meta", canView, c.meta);
router.get("/summary", canView, c.summary);

router.get("/customers", canView, c.listCustomers);
router.post("/customers", canEdit, c.createCustomer);
router.put("/customers/:id", canEdit, c.updateCustomer);

router.get("/customers/:id", canView, c.customerProfile);

router.get("/lookups", canView, c.listLookups);
router.post("/lookups", canEdit, c.createLookup);
router.put("/lookups/:id", canEdit, c.updateLookup);

router.get("/categories", canView, c.listCategories);
router.post("/categories", canEdit, c.createCategory);
router.put("/categories/:id", canEdit, c.updateCategory);

router.get("/buyers", canView, c.listBuyers);
router.post("/buyers", canEdit, c.createBuyer);
router.get("/buyers/:id", canView, c.buyerProfile);
router.put("/buyers/:id", canEdit, c.updateBuyer);

router.get("/orders", canView, c.listOrders);
router.post("/orders", canEdit, c.createOrder);
router.get("/orders/:id", canView, c.getOrder);
router.put("/orders/:id", canEdit, c.updateOrder);
router.delete("/orders/:id", canEdit, c.deleteOrder);
router.post("/orders/:id/status", canEdit, c.changeStatus);
router.post("/orders/:id/stock", canEdit, c.addStock);
router.post("/orders/:id/deliveries", canEdit, c.addDelivery);
router.put("/orders/:id/deliveries/:deliveryId", adminOnly, c.editDelivery);

module.exports = router;
