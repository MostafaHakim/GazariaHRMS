const express = require("express");
const { authorize } = require("../middleware/authMiddleware");
const c = require("../controllers/accountsController");

const router = express.Router();
// অ্যাকাউন্টস মডিউল: শুধু ADMIN ও ACCOUNTS (HR ঢুকতে পারবে না)
router.use(authorize("ADMIN", "ACCOUNTS"));

router.get("/dashboard", c.dashboard);

router.get("/accounts", c.listAccounts);
router.post("/accounts", c.createAccount);
router.put("/accounts/:id", c.updateAccount);

router.get("/parties", c.listParties);
router.post("/parties", c.createParty);
router.put("/parties/:id", c.updateParty);

router.get("/vouchers", c.listVouchers);
router.post("/vouchers", c.createVoucher);
router.get("/vouchers/:id", c.getVoucher);
router.put("/vouchers/:id", c.updateVoucher);
router.post("/vouchers/:id/approve", c.approveVoucher);
router.post("/vouchers/:id/void", c.voidVoucher);

router.get("/invoices", c.listInvoices);
router.post("/invoices", c.createInvoice);
router.post("/invoices/:id/cancel", c.cancelInvoice);

router.get("/cheques", c.listCheques);
router.post("/cheques", c.createCheque);
router.post("/cheques/:id/clear", c.clearCheque);
router.post("/cheques/:id/bounce", c.bounceCheque);
router.post("/cheques/:id/cancel", c.cancelCheque);

router.get("/budget", c.getBudget);
router.put("/budget", c.saveBudget);

router.get("/locks", c.listLocks);
router.post("/locks", c.lockMonth);
router.delete("/locks/:month", c.unlockMonth);

router.get("/reports/cash-book", c.cashBook);
router.get("/reports/ledger", c.ledger);
router.get("/reports/trial-balance", c.trialBalance);
router.get("/reports/profit-loss", c.profitLoss);
router.get("/reports/balance-sheet", c.balanceSheet);
router.get("/reports/cash-flow", c.cashFlow);
router.get("/reports/aging", c.aging);
router.get("/reports/party-ledger", c.partyLedger);

router.get("/hr-sync", c.hrSyncPreview);
router.post("/hr-sync", c.hrSyncRun);

module.exports = router;
