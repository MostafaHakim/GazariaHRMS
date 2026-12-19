const mongoose = require("mongoose");
const Company = require("../models/Company");
const { MkCustomer, MkBuyer, MkCategory, MkLookup, LOOKUP_KINDS, MkOrder, ORDER_STATUSES, UNITS, CONSTRUCTIONS } = require("../models/Marketing");
const escapeRegex = require("../utils/escapeRegex");
const { writeAudit } = require("../services/auditService");
const svc = require("../services/marketingService");

const bad = (res, message, status = 400) => res.status(status).json({ success: false, message });
const actorName = (req) => req.user?.name || req.user?.username || "";

// আইটেমের গড় ডেলিভারি অগ্রগতি (০–১০০%)
const progressOf = (order) => {
  const items = order.items || [];
  if (!items.length) return 0;
  const sum = items.reduce((s, i) => s + Math.min(1, (i.deliveredQty || 0) / (i.qty || 1)), 0);
  return Math.round((sum / items.length) * 100);
};

const decorate = (order, today = svc.todayBD()) => ({
  ...order,
  progress: progressOf(order),
  isOverdue: !!order.deliveryDate && svc.OPEN_STATUSES.includes(order.status) && order.status !== "ON_HOLD" && order.deliveryDate.toISOString().slice(0, 10) < today,
  nextStatuses: svc.allowedNextStatuses(order),
});

// ================= Customers =================
exports.listCustomers = async (req, res, next) => {
  try {
    const q = { company: req.companyId };
    if (req.query.active !== "all") q.isActive = true;
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(req.query.search), "i");
      q.$or = [{ name: rx }, { contactPerson: rx }, { phone: rx }];
    }
    const customers = await MkCustomer.find(q).sort({ name: 1 }).limit(1000).lean();
    res.json({ success: true, customers });
  } catch (e) { next(e); }
};

const customerBody = (b = {}) => ({
  name: String(b.name || "").trim(),
  contactPerson: String(b.contactPerson || "").trim(),
  phone: String(b.phone || "").trim(),
  email: String(b.email || "").trim().toLowerCase(),
  address: String(b.address || "").trim(),
  country: String(b.country || "").trim() || "Bangladesh",
  notes: String(b.notes || "").trim(),
  ...(b.deliveryAddress !== undefined ? { deliveryAddress: String(b.deliveryAddress || "").trim() } : {}),
  ...(Array.isArray(b.representatives)
    ? {
        representatives: b.representatives
          .map((r) => ({ ...(r?._id && mongoose.isValidObjectId(r._id) ? { _id: r._id } : {}), name: String(r?.name || "").trim(), designation: String(r?.designation || "").trim(), phone: String(r?.phone || "").trim(), email: String(r?.email || "").trim() }))
          .filter((r) => r.name),
      }
    : {}),
});

exports.createCustomer = async (req, res, next) => {
  try {
    const body = customerBody(req.body);
    if (!body.name) return bad(res, "Customer name is required");
    const dup = await MkCustomer.findOne({ company: req.companyId, name: new RegExp(`^${escapeRegex(body.name)}$`, "i") }).lean();
    if (dup) return bad(res, "A customer with this name already exists", 409);
    const customer = await MkCustomer.create({ ...body, company: req.companyId, createdBy: req.user._id });
    await writeAudit(req, { action: "CREATE_CUSTOMER", module: "MARKETING", targetId: customer._id, details: { name: customer.name } });
    res.status(201).json({ success: true, customer });
  } catch (e) { next(e); }
};

exports.updateCustomer = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid customer id");
    const customer = await MkCustomer.findOne({ _id: req.params.id, company: req.companyId });
    if (!customer) return bad(res, "Customer not found", 404);
    const body = customerBody(req.body);
    if (!body.name) return bad(res, "Customer name is required");
    const dup = await MkCustomer.findOne({ company: req.companyId, _id: { $ne: customer._id }, name: new RegExp(`^${escapeRegex(body.name)}$`, "i") }).lean();
    if (dup) return bad(res, "A customer with this name already exists", 409);
    Object.assign(customer, body);
    if (typeof req.body.isActive === "boolean") customer.isActive = req.body.isActive;
    await customer.save();
    await writeAudit(req, { action: "UPDATE_CUSTOMER", module: "MARKETING", targetId: customer._id, details: { name: customer.name } });
    res.json({ success: true, customer });
  } catch (e) { next(e); }
};

// ================= Buyers =================
exports.listBuyers = async (req, res, next) => {
  try {
    const q = { company: req.companyId };
    if (req.query.active !== "all") q.isActive = true;
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(req.query.search), "i");
      q.$or = [{ name: rx }, { contactPerson: rx }, { phone: rx }];
    }
    const buyers = await MkBuyer.find(q).sort({ name: 1 }).limit(1000).lean();
    res.json({ success: true, buyers });
  } catch (e) { next(e); }
};

exports.createBuyer = async (req, res, next) => {
  try {
    const body = customerBody(req.body);
    body.country = String(req.body?.country || "").trim();
    if (!body.name) return bad(res, "Buyer name is required");
    const dup = await MkBuyer.findOne({ company: req.companyId, name: new RegExp(`^${escapeRegex(body.name)}$`, "i") }).lean();
    if (dup) return bad(res, "A buyer with this name already exists", 409);
    const buyer = await MkBuyer.create({ ...body, company: req.companyId, createdBy: req.user._id });
    await writeAudit(req, { action: "CREATE_BUYER", module: "MARKETING", targetId: buyer._id, details: { name: buyer.name } });
    res.status(201).json({ success: true, buyer });
  } catch (e) { next(e); }
};

exports.updateBuyer = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid buyer id");
    const buyer = await MkBuyer.findOne({ _id: req.params.id, company: req.companyId });
    if (!buyer) return bad(res, "Buyer not found", 404);
    const body = customerBody(req.body);
    body.country = String(req.body?.country || "").trim();
    if (!body.name) return bad(res, "Buyer name is required");
    const dup = await MkBuyer.findOne({ company: req.companyId, _id: { $ne: buyer._id }, name: new RegExp(`^${escapeRegex(body.name)}$`, "i") }).lean();
    if (dup) return bad(res, "A buyer with this name already exists", 409);
    Object.assign(buyer, body);
    if (typeof req.body.isActive === "boolean") buyer.isActive = req.body.isActive;
    await buyer.save();
    await writeAudit(req, { action: "UPDATE_BUYER", module: "MARKETING", targetId: buyer._id, details: { name: buyer.name } });
    res.json({ success: true, buyer });
  } catch (e) { next(e); }
};

// ---- Buyer / Customer প্রোফাইল: তথ্য + সব অর্ডারের ইতিহাস + মোট হিসাব
const partyProfile = (field, Model, populateField, label) => async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, `Invalid ${label} id`);
    const party = await Model.findOne({ _id: req.params.id, company: req.companyId }).lean();
    if (!party) return bad(res, `${label[0].toUpperCase()}${label.slice(1)} not found`, 404);

    const orders = await MkOrder.find({ company: req.companyId, [field]: party._id })
      .select("-deliveries.items -statusHistory -stockIns")
      .populate(populateField, "name")
      .populate("category", "name")
      .sort({ orderDate: -1, createdAt: -1 })
      .limit(1000)
      .lean();

    const today = svc.todayBD();
    const rows = orders.map((o) => {
      const d = decorate(o, today);
      const orderedQty = o.items.reduce((s, i) => s + (i.qty || 0), 0);
      const deliveredQty = o.items.reduce((s, i) => s + (i.deliveredQty || 0), 0);
      return { ...d, orderedQty: svc.round4(orderedQty), deliveredQty: svc.round4(deliveredQty), pendingQty: svc.round4(Math.max(0, o.items.reduce((s, i) => s + Math.max(0, i.qty - (i.deliveredQty || 0)), 0))), deliveryCount: (o.deliveries || []).length };
    });

    const live = rows.filter((o) => !["DRAFT", "CANCELLED"].includes(o.status));
    const byCurrency = {};
    live.forEach((o) => { byCurrency[o.currency] = (byCurrency[o.currency] || 0) + (o.total || 0); });
    const stats = {
      totalOrders: rows.length,
      openOrders: rows.filter((o) => svc.OPEN_STATUSES.includes(o.status)).length,
      deliveredOrders: rows.filter((o) => o.status === "DELIVERED").length,
      cancelledOrders: rows.filter((o) => o.status === "CANCELLED").length,
      overdueOrders: rows.filter((o) => o.isOverdue).length,
      value: Object.entries(byCurrency).map(([currency, value]) => ({ currency, value: svc.round2(value) })),
    };
    res.json({ success: true, [label]: party, stats, orders: rows });
  } catch (e) { next(e); }
};
exports.buyerProfile = partyProfile("buyer", MkBuyer, "customer", "buyer");
exports.customerProfile = partyProfile("customer", MkCustomer, "buyer", "customer");

// ================= Lookups: vehicle / driver / sales rep =================
exports.listLookups = async (req, res, next) => {
  try {
    const q = { company: req.companyId };
    if (req.query.kind) {
      if (!LOOKUP_KINDS.includes(req.query.kind)) return bad(res, "Invalid kind");
      q.kind = req.query.kind;
    }
    if (req.query.active !== "all") q.isActive = true;
    const lookups = await MkLookup.find(q).sort({ name: 1 }).limit(1000).lean();
    res.json({ success: true, lookups });
  } catch (e) { next(e); }
};

exports.createLookup = async (req, res, next) => {
  try {
    const kind = req.body?.kind;
    if (!LOOKUP_KINDS.includes(kind)) return bad(res, "Invalid kind");
    const name = String(req.body?.name || "").trim();
    if (!name) return bad(res, "Name is required");
    const dup = await MkLookup.findOne({ company: req.companyId, kind, name: new RegExp(`^${escapeRegex(name)}$`, "i") }).lean();
    if (dup) return bad(res, "Already in the list", 409);
    const lookup = await MkLookup.create({ company: req.companyId, kind, name, phone: String(req.body?.phone || "").trim(), createdBy: req.user._id });
    await writeAudit(req, { action: "CREATE_MK_LOOKUP", module: "MARKETING", targetId: lookup._id, details: { kind, name } });
    res.status(201).json({ success: true, lookup });
  } catch (e) { next(e); }
};

exports.updateLookup = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid id");
    const lookup = await MkLookup.findOne({ _id: req.params.id, company: req.companyId });
    if (!lookup) return bad(res, "Not found", 404);
    if (req.body?.name !== undefined) {
      const name = String(req.body.name || "").trim();
      if (!name) return bad(res, "Name is required");
      const dup = await MkLookup.findOne({ company: req.companyId, kind: lookup.kind, _id: { $ne: lookup._id }, name: new RegExp(`^${escapeRegex(name)}$`, "i") }).lean();
      if (dup) return bad(res, "Already in the list", 409);
      lookup.name = name;
    }
    if (req.body?.phone !== undefined) lookup.phone = String(req.body.phone || "").trim();
    if (typeof req.body?.isActive === "boolean") lookup.isActive = req.body.isActive;
    await lookup.save();
    res.json({ success: true, lookup });
  } catch (e) { next(e); }
};

// ================= Job categories =================
exports.listCategories = async (req, res, next) => {
  try {
    const q = { company: req.companyId };
    if (req.query.active !== "all") q.isActive = true;
    const categories = await MkCategory.find(q).sort({ name: 1 }).limit(500).lean();
    res.json({ success: true, categories });
  } catch (e) { next(e); }
};

exports.createCategory = async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) return bad(res, "Category name is required");
    const dup = await MkCategory.findOne({ company: req.companyId, name: new RegExp(`^${escapeRegex(name)}$`, "i") }).lean();
    if (dup) return bad(res, "This category already exists", 409);
    const category = await MkCategory.create({ company: req.companyId, name, createdBy: req.user._id });
    await writeAudit(req, { action: "CREATE_JOB_CATEGORY", module: "MARKETING", targetId: category._id, details: { name } });
    res.status(201).json({ success: true, category });
  } catch (e) { next(e); }
};

exports.updateCategory = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid category id");
    const category = await MkCategory.findOne({ _id: req.params.id, company: req.companyId });
    if (!category) return bad(res, "Category not found", 404);
    if (req.body?.name !== undefined) {
      const name = String(req.body.name || "").trim();
      if (!name) return bad(res, "Category name is required");
      const dup = await MkCategory.findOne({ company: req.companyId, _id: { $ne: category._id }, name: new RegExp(`^${escapeRegex(name)}$`, "i") }).lean();
      if (dup) return bad(res, "This category already exists", 409);
      category.name = name;
    }
    if (typeof req.body?.isActive === "boolean") category.isActive = req.body.isActive;
    await category.save();
    res.json({ success: true, category });
  } catch (e) { next(e); }
};

// ================= Orders / Jobs =================
exports.meta = (req, res) => res.json({ success: true, statuses: ORDER_STATUSES, units: UNITS, constructions: CONSTRUCTIONS, overDeliveryTolerance: svc.OVER_DELIVERY_TOLERANCE });

exports.listOrders = async (req, res, next) => {
  try {
    const { status, customer, buyer, category, search, from, to, overdue } = req.query;
    const q = { company: req.companyId };
    if (status && ORDER_STATUSES.includes(status)) q.status = status;
    else if (status === "OPEN") q.status = { $in: svc.OPEN_STATUSES };
    if (customer && mongoose.isValidObjectId(customer)) q.customer = customer;
    if (buyer && mongoose.isValidObjectId(buyer)) q.buyer = buyer;
    if (category && mongoose.isValidObjectId(category)) q.category = category;
    const f = svc.parseDate(from);
    const t = svc.parseDate(to);
    if (f || t) q.orderDate = { ...(f ? { $gte: f } : {}), ...(t ? { $lte: t } : {}) };
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      q.$or = [{ orderNo: rx }, { jobNo: rx }, { workOrderNo: rx }, { bookingNo: rx }, { "items.style": rx }, { "items.orderNo": rx }, { buyerPO: rx }, { "deliveries.challanNo": rx }, { "items.itemName": rx }, { "items.color": rx }];
    }
    if (overdue === "1") {
      q.status = { $in: ["CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED"] };
      q.deliveryDate = { $lt: svc.parseDate(svc.todayBD()) };
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 200);
    const [total, rows] = await Promise.all([
      MkOrder.countDocuments(q),
      MkOrder.find(q)
        .select("-deliveries -statusHistory -stockIns")
        .populate("customer", "name country")
        .populate("buyer", "name country")
        .populate("category", "name")
        .populate("salesPerson", "name")
        .sort({ orderDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    const today = svc.todayBD();
    res.json({ success: true, total, page, limit, orders: rows.map((o) => decorate(o, today)) });
  } catch (e) { next(e); }
};

exports.getOrder = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid order id");
    const order = await MkOrder.findOne({ _id: req.params.id, company: req.companyId })
      .populate("customer")
      .populate("buyer")
      .populate("category", "name")
      .populate("salesPerson", "name")
      .populate("createdBy", "name")
      .lean();
    if (!order) return bad(res, "Order not found", 404);
    // QR চালু হওয়ার আগের পুরনো চালানগুলোর জন্য টোকেন একবার বানিয়ে রাখা
    for (const d of order.deliveries || []) {
      if (d.publicToken) continue;
      const tok = svc.newPublicToken();
      await MkOrder.updateOne({ _id: order._id, "deliveries._id": d._id }, { $set: { "deliveries.$.publicToken": tok } }, { timestamps: false });
      d.publicToken = tok;
    }
    res.json({ success: true, order: decorate(order) });
  } catch (e) { next(e); }
};

// customer ঐ কোম্পানির ও সক্রিয় কিনা যাচাই
const checkCustomer = async (companyId, id) => {
  if (!id || !mongoose.isValidObjectId(id)) return "Select a customer";
  const c = await MkCustomer.findOne({ _id: id, company: companyId, isActive: true }).select("_id").lean();
  return c ? null : "Customer not found or inactive";
};

const checkBuyer = async (companyId, id) => {
  if (!id || !mongoose.isValidObjectId(id)) return "Select a buyer";
  const b = await MkBuyer.findOne({ _id: id, company: companyId, isActive: true }).select("_id").lean();
  return b ? null : "Buyer not found or inactive";
};

const checkCategory = async (companyId, id) => {
  if (!id || !mongoose.isValidObjectId(id)) return "Select a job category";
  const c = await MkCategory.findOne({ _id: id, company: companyId, isActive: true }).select("_id").lean();
  return c ? null : "Category not found or inactive";
};
const jobTexts = (b = {}) => ({
  workOrderNo: String(b.workOrderNo || "").trim(),
  bookingNo: String(b.bookingNo || "").trim(),
  customerRep: String(b.customerRep || "").trim(),
  salesRep: String(b.salesRep || "").trim(),
});

const cleanJobNo = (v) => String(v || "").trim().replace(/\s+/g, " ");
const jobNoTaken = async (companyId, jobNo, exceptId = null) =>
  !!(await MkOrder.findOne({ company: companyId, jobNo: new RegExp(`^${escapeRegex(jobNo)}$`, "i"), ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select("_id").lean());

exports.createOrder = async (req, res, next) => {
  try {
    const b = req.body || {};
    const jobNo = cleanJobNo(b.jobNo);
    if (!jobNo) return bad(res, "Job number is required");
    if (await jobNoTaken(req.companyId, jobNo)) return bad(res, `Job no ${jobNo} already exists`, 409);
    const catErr = await checkCategory(req.companyId, b.category);
    if (catErr) return bad(res, catErr);
    const buyerErr = await checkBuyer(req.companyId, b.buyer);
    if (buyerErr) return bad(res, buyerErr);
    const err = await checkCustomer(req.companyId, b.customer);
    if (err) return bad(res, err);

    const orderDate = svc.parseDate(b.orderDate) || svc.parseDate(svc.todayBD());
    const deliveryDate = b.deliveryDate ? svc.parseDate(b.deliveryDate) : null;
    if (orderDate === undefined || deliveryDate === undefined) return bad(res, "Invalid date");
    if (deliveryDate && deliveryDate < orderDate) return bad(res, "Delivery date cannot be before the order date");

    const { items, error } = svc.sanitizeItems(b.items);
    if (error) return bad(res, error);
    const totals = svc.computeTotals(items, b.discount, b.taxPercent);

    const confirmNow = b.confirmNow === true;
    const orderNo = await svc.nextOrderNo(req.companyId, orderDate);
    const status = confirmNow ? "CONFIRMED" : "DRAFT";
    const order = await MkOrder.create({
      company: req.companyId,
      orderNo,
      jobNo,
      category: b.category,
      ...jobTexts(b),
      salesRep: String(b.salesRep || "").trim() || actorName(req),
      buyer: b.buyer,
      customer: b.customer,
      buyerPO: String(b.buyerPO || "").trim(),
      orderDate,
      deliveryDate,
      currency: ["BDT", "USD", "EUR"].includes(b.currency) ? b.currency : "BDT",
      items,
      ...totals,
      advanceReceived: Math.max(0, Number(b.advanceReceived) || 0),
      paymentTerms: String(b.paymentTerms || "").trim(),
      notes: String(b.notes || "").trim(),
      status,
      confirmedAt: confirmNow ? new Date() : null,
      statusHistory: [{ from: "", to: status, by: req.user._id, byName: actorName(req), note: confirmNow ? "Created & confirmed" : "Created" }],
      salesPerson: req.user._id,
      createdBy: req.user._id,
    });
    await writeAudit(req, { action: "CREATE_ORDER", module: "MARKETING", targetId: order._id, details: { orderNo, jobNo, status, total: totals.total } });
    res.status(201).json({ success: true, order });
  } catch (e) { next(e); }
};

exports.updateOrder = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid order id");
    const order = await MkOrder.findOne({ _id: req.params.id, company: req.companyId });
    if (!order) return bad(res, "Order not found", 404);
    if (["DELIVERED", "CANCELLED"].includes(order.status)) return bad(res, `A ${order.status.toLowerCase()} order cannot be edited`);

    const b = req.body || {};
    const fullEdit = ["DRAFT", "CONFIRMED"].includes(order.status);

    if (b.jobNo !== undefined) {
      const jobNo = cleanJobNo(b.jobNo);
      if (!jobNo) return bad(res, "Job number is required");
      if (jobNo !== order.jobNo) {
        if (order.deliveries.length) return bad(res, "Job number cannot be changed after a delivery has been recorded");
        if (await jobNoTaken(req.companyId, jobNo, order._id)) return bad(res, `Job no ${jobNo} already exists`, 409);
        order.jobNo = jobNo;
      }
    }
    if (b.category !== undefined && String(b.category) !== String(order.category || "")) {
      const err = await checkCategory(req.companyId, b.category);
      if (err) return bad(res, err);
      order.category = b.category;
    }
    ["workOrderNo", "bookingNo", "customerRep", "salesRep"].forEach((k) => { if (b[k] !== undefined) order[k] = String(b[k]).trim(); });
    if (fullEdit) {
      if (b.buyer !== undefined && String(b.buyer) !== String(order.buyer || "")) {
        const err = await checkBuyer(req.companyId, b.buyer);
        if (err) return bad(res, err);
        order.buyer = b.buyer;
      }
      if (b.customer !== undefined && String(b.customer) !== String(order.customer)) {
        const err = await checkCustomer(req.companyId, b.customer);
        if (err) return bad(res, err);
        order.customer = b.customer;
      }
      if (b.orderDate !== undefined) {
        const d = svc.parseDate(b.orderDate);
        if (!d) return bad(res, "Invalid order date");
        order.orderDate = d;
      }
      if (b.currency !== undefined && ["BDT", "USD", "EUR"].includes(b.currency)) order.currency = b.currency;
      if (b.items !== undefined || b.discount !== undefined || b.taxPercent !== undefined) {
        let items = order.items.map((i) => i.toObject());
        if (b.items !== undefined) {
          const r = svc.sanitizeItems(b.items, items);
          if (r.error) return bad(res, r.error);
          items = r.items;
          order.items = items;
        }
        const totals = svc.computeTotals(items, b.discount ?? order.discount, b.taxPercent ?? order.taxPercent);
        Object.assign(order, totals);
      }
    } else if (b.items !== undefined || b.buyer !== undefined || b.customer !== undefined || b.orderDate !== undefined || b.discount !== undefined || b.taxPercent !== undefined) {
      return bad(res, "Items, prices, buyer and customer can only be changed while the order is Draft or Confirmed");
    }

    if (b.deliveryDate !== undefined) {
      const d = b.deliveryDate ? svc.parseDate(b.deliveryDate) : null;
      if (d === undefined) return bad(res, "Invalid delivery date");
      order.deliveryDate = d;
    }
    if (order.deliveryDate && order.deliveryDate < order.orderDate) return bad(res, "Delivery date cannot be before the order date");
    if (b.buyerPO !== undefined) order.buyerPO = String(b.buyerPO).trim();
    if (b.paymentTerms !== undefined) order.paymentTerms = String(b.paymentTerms).trim();
    if (b.notes !== undefined) order.notes = String(b.notes).trim();
    if (b.advanceReceived !== undefined) order.advanceReceived = Math.max(0, Number(b.advanceReceived) || 0);
    order.updatedBy = req.user._id;

    await order.save();
    await writeAudit(req, { action: "UPDATE_ORDER", module: "MARKETING", targetId: order._id, details: { orderNo: order.orderNo, status: order.status, total: order.total } });
    res.json({ success: true, order });
  } catch (e) { next(e); }
};

// শুধু DRAFT অর্ডার মোছা যায়; বাকিগুলো Cancel করতে হবে
exports.deleteOrder = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid order id");
    const order = await MkOrder.findOne({ _id: req.params.id, company: req.companyId });
    if (!order) return bad(res, "Order not found", 404);
    if (order.status !== "DRAFT") return bad(res, "Only draft orders can be deleted. Cancel the order instead.");
    if (order.stockIns?.length) return bad(res, "This job already has stock entries, so it cannot be deleted. Cancel it instead.");
    await order.deleteOne();
    await writeAudit(req, { action: "DELETE_ORDER", module: "MARKETING", targetId: order._id, details: { orderNo: order.orderNo } });
    res.json({ success: true, message: "Draft order deleted" });
  } catch (e) { next(e); }
};

exports.changeStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid order id");
    const { status, note } = req.body || {};
    if (!ORDER_STATUSES.includes(status)) return bad(res, "Invalid status");
    const order = await MkOrder.findOne({ _id: req.params.id, company: req.companyId });
    if (!order) return bad(res, "Order not found", 404);

    if (!svc.allowedNextStatuses(order).includes(status)) {
      return bad(res, `Cannot move an order from ${order.status} to ${status}`);
    }
    const cleanNote = String(note || "").trim();
    if (status === "CANCELLED" && !cleanNote) return bad(res, "Please give a reason for cancelling");

    const from = order.status;
    if (status === "ON_HOLD") order.onHoldFrom = from;
    if (from === "ON_HOLD") order.onHoldFrom = "";
    if (status === "CONFIRMED") order.confirmedAt = new Date();
    if (status === "CANCELLED") order.cancelReason = cleanNote;
    order.status = status;
    order.updatedBy = req.user._id;
    order.statusHistory.push({ from, to: status, by: req.user._id, byName: actorName(req), note: cleanNote });
    await order.save();

    await writeAudit(req, { action: "ORDER_STATUS", module: "MARKETING", targetId: order._id, details: { orderNo: order.orderNo, from, to: status, note: cleanNote } });
    res.json({ success: true, order });
  } catch (e) { next(e); }
};

// জবের আন্ডারে স্টক জমা (ইনপুট: date, ref, note, items:[{item, qty}])
exports.addStock = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid order id");
    const order = await MkOrder.findOne({ _id: req.params.id, company: req.companyId });
    if (!order) return bad(res, "Job not found", 404);
    if (!svc.STOCKABLE_STATUSES.includes(order.status)) return bad(res, `Stock cannot be added to a ${order.status.toLowerCase().replace("_", " ")} job`);

    const b = req.body || {};
    const date = svc.parseDate(b.date) || svc.parseDate(svc.todayBD());
    if (date === undefined) return bad(res, "Invalid date");
    const lines = (Array.isArray(b.items) ? b.items : []).filter((l) => Number(l?.qty) > 0);
    if (!lines.length) return bad(res, "Enter a quantity for at least one item");

    const seen = new Set();
    const applied = [];
    for (const l of lines) {
      const item = mongoose.isValidObjectId(l.item) ? order.items.id(l.item) : null;
      if (!item) return bad(res, "One of the items is not part of this job");
      if (seen.has(String(item._id))) return bad(res, `${item.itemName} appears twice in this entry`);
      seen.add(String(item._id));
      const addQty = svc.round4(Number(l.qty));
      // অর্ডারের চেয়ে (সহনসীমা সহ) বেশি স্টক জমা করা যাবে না — কারণ তার বেশি ডেলিভারি দেওয়াই যাবে না
      const stockCap = svc.round4(item.qty * (1 + svc.OVER_DELIVERY_TOLERANCE));
      const newStock = svc.round4((item.stockQty || 0) + addQty);
      if (newStock > stockCap) {
        const room = Math.max(0, svc.round4(stockCap - (item.stockQty || 0)));
        return bad(res, `${item.itemName}: stock would become ${newStock} ${item.unit}, which is more than the ordered quantity (${item.qty}) plus ${svc.OVER_DELIVERY_TOLERANCE * 100}% tolerance. You can add at most ${room} ${item.unit} more.`);
      }
      applied.push({ item, qty: addQty });
    }
    applied.forEach(({ item, qty }) => { item.stockQty = svc.round4((item.stockQty || 0) + qty); });
    order.stockIns.push({
      date,
      ref: String(b.ref || "").trim(),
      note: String(b.note || "").trim(),
      items: applied.map(({ item, qty }) => ({ item: item._id, qty })),
      createdBy: req.user._id,
      createdByName: actorName(req),
    });
    order.updatedBy = req.user._id;
    await order.save();
    await writeAudit(req, { action: "JOB_STOCK_IN", module: "MARKETING", targetId: order._id, details: { jobNo: order.jobNo, orderNo: order.orderNo, ref: b.ref || "" } });
    res.status(201).json({ success: true, order });
  } catch (e) { next(e); }
};

// ডেলিভারি + চালান: স্টকে থাকা পরিমাণের বেশি পাঠানো যাবে না; চালান নম্বর বাধ্যতামূলক ও ইউনিক
exports.addDelivery = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, "Invalid order id");
    const order = await MkOrder.findOne({ _id: req.params.id, company: req.companyId }).populate("customer", "name address deliveryAddress contactPerson phone");
    if (!order) return bad(res, "Job not found", 404);
    if (!svc.DELIVERABLE_STATUSES.includes(order.status)) {
      return bad(res, order.status === "DRAFT" ? "Confirm the job before recording a delivery" : `Deliveries cannot be recorded for a ${order.status.toLowerCase().replace("_", " ")} job`);
    }

    const b = req.body || {};
    const date = svc.parseDate(b.date) || svc.parseDate(svc.todayBD());
    if (date === undefined) return bad(res, "Invalid delivery date");
    const lines = (Array.isArray(b.items) ? b.items : []).filter((l) => Number(l?.qty) > 0);
    if (!lines.length) return bad(res, "Enter a delivered quantity for at least one item");

    const seen = new Set();
    const applied = [];
    for (const l of lines) {
      const item = mongoose.isValidObjectId(l.item) ? order.items.id(l.item) : null;
      if (!item) return bad(res, "One of the delivered items is not part of this job");
      if (seen.has(String(item._id))) return bad(res, `${item.itemName} appears twice in this delivery`);
      seen.add(String(item._id));
      const qty = svc.round4(Number(l.qty));
      const cartons = Number(l.cartons) || 0;
      if (cartons < 0 || !Number.isInteger(cartons)) return bad(res, `${item.itemName}: cartons must be a whole number (0 or more)`);
      const inStock = svc.round4((item.stockQty || 0) - (item.deliveredQty || 0));
      if (qty > inStock) return bad(res, `${item.itemName}: only ${inStock} ${item.unit} in stock for this job. Add stock first.`);
      const cap = svc.round4(item.qty * (1 + svc.OVER_DELIVERY_TOLERANCE));
      if (svc.round4(item.deliveredQty + qty) > cap) {
        return bad(res, `${item.itemName}: delivery would exceed the ordered quantity (${item.qty}) by more than ${svc.OVER_DELIVERY_TOLERANCE * 100}%`);
      }
      applied.push({ item, qty, cartons });
    }

    // কোম্পানির ঠিকানা সবসময় Company Profile থেকে; ডেলিভারি ঠিকানা না দিলে কাস্টমারের ডেলিভারি/মূল ঠিকানা
    const co = await Company.findById(req.companyId).select("name legalName address phone email").lean();
    const text = (v, fallback = "") => (v === undefined || v === null ? fallback : String(v).trim());
    const cust = order.customer || {};

    const challanNo = await svc.nextChallanNo(req.companyId, date);
    applied.forEach(({ item, qty }) => { item.deliveredQty = svc.round4(item.deliveredQty + qty); });
    order.deliveries.push({
      date,
      challanNo,
      publicToken: svc.newPublicToken(),
      vehicleNo: text(b.vehicleNo),
      driverName: text(b.driverName),
      note: text(b.note),
      fromName: co?.legalName || co?.name || "",
      fromAddress: co?.address || "",
      fromPhone: [co?.phone, co?.email].filter(Boolean).join(" · "),
      customerAddress: cust.address || "",
      shipToName: text(b.shipToName, cust.name || ""),
      shipToAddress: text(b.shipToAddress, cust.deliveryAddress || cust.address || ""),
      shipToContact: text(b.shipToContact, [cust.contactPerson, cust.phone].filter(Boolean).join(" · ")),
      items: applied.map(({ item, qty, cartons }) => ({ item: item._id, qty, cartons })),
      createdBy: req.user._id,
      createdByName: actorName(req),
    });

    const from = order.status;
    const complete = order.items.every((i) => i.deliveredQty >= i.qty);
    order.status = complete ? "DELIVERED" : "PARTIAL_DELIVERED";
    if (order.status !== from) {
      order.statusHistory.push({ from, to: order.status, by: req.user._id, byName: actorName(req), note: `Delivery recorded (challan ${challanNo})` });
    }
    order.updatedBy = req.user._id;
    await order.save();

    await writeAudit(req, { action: "ORDER_DELIVERY", module: "MARKETING", targetId: order._id, details: { jobNo: order.jobNo, orderNo: order.orderNo, challanNo, status: order.status } });
    res.status(201).json({ success: true, order });
  } catch (e) { next(e); }
};

// ডেলিভারি/চালান সংশোধন (শুধু ADMIN — রুটে authorize করা)। চালান নম্বর ও QR টোকেন অপরিবর্তিত থাকে।
// পুরনো পরিমাণ ফেরত ধরে নতুন পরিমাণ আবার স্টক ও অর্ডার সীমার বিপরীতে যাচাই হয়।
exports.editDelivery = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.deliveryId)) return bad(res, "Invalid id");
    const order = await MkOrder.findOne({ _id: req.params.id, company: req.companyId });
    if (!order) return bad(res, "Job not found", 404);
    if (order.status === "CANCELLED") return bad(res, "A cancelled job cannot be edited");
    const delivery = order.deliveries.id(req.params.deliveryId);
    if (!delivery) return bad(res, "Delivery not found", 404);

    const b = req.body || {};
    const date = b.date ? svc.parseDate(b.date) : delivery.date;
    if (date === undefined) return bad(res, "Invalid delivery date");
    const lines = (Array.isArray(b.items) ? b.items : []).filter((l) => Number(l?.qty) > 0);
    if (!lines.length) return bad(res, "Enter a delivered quantity for at least one item");

    // এই ডেলিভারির পুরনো পরিমাণ আইটেম অনুযায়ী
    const oldQty = new Map();
    delivery.items.forEach((l) => oldQty.set(String(l.item), (oldQty.get(String(l.item)) || 0) + l.qty));

    const seen = new Set();
    const newLines = [];
    for (const l of lines) {
      const item = mongoose.isValidObjectId(l.item) ? order.items.id(l.item) : null;
      if (!item) return bad(res, "One of the delivered items is not part of this job");
      const key = String(item._id);
      if (seen.has(key)) return bad(res, `${item.itemName} appears twice in this delivery`);
      seen.add(key);
      const qty = svc.round4(Number(l.qty));
      const cartons = Number(l.cartons) || 0;
      if (cartons < 0 || !Number.isInteger(cartons)) return bad(res, `${item.itemName}: cartons must be a whole number (0 or more)`);
      // এই ডেলিভারি বাদে বাকি ডেলিভারিতে এই আইটেম কত গেছে
      const others = svc.round4((item.deliveredQty || 0) - (oldQty.get(key) || 0));
      const inStock = svc.round4((item.stockQty || 0) - others);
      if (qty > inStock) return bad(res, `${item.itemName}: only ${Math.max(0, inStock)} ${item.unit} available for this challan. Add stock first.`);
      const cap = svc.round4(item.qty * (1 + svc.OVER_DELIVERY_TOLERANCE));
      if (svc.round4(others + qty) > cap) return bad(res, `${item.itemName}: total delivery would exceed the ordered quantity (${item.qty}) by more than ${svc.OVER_DELIVERY_TOLERANCE * 100}%`);
      newLines.push({ item: item._id, qty, cartons });
    }

    const summarize = (arr) => arr.map((l) => ({ item: String(l.item), qty: l.qty, cartons: l.cartons || 0 }));
    const before = { date: delivery.date, vehicleNo: delivery.vehicleNo, driverName: delivery.driverName, shipToName: delivery.shipToName, shipToAddress: delivery.shipToAddress, shipToContact: delivery.shipToContact, note: delivery.note, items: summarize(delivery.items) };

    // আইটেমের deliveredQty নতুন করে হিসাব: (অন্য ডেলিভারি) + (এই ডেলিভারির নতুন পরিমাণ)
    const newQty = new Map(newLines.map((l) => [String(l.item), l.qty]));
    new Set([...oldQty.keys(), ...newQty.keys()]).forEach((key) => {
      const item = order.items.id(key);
      if (!item) return;
      item.deliveredQty = Math.max(0, svc.round4((item.deliveredQty || 0) - (oldQty.get(key) || 0) + (newQty.get(key) || 0)));
    });

    const text = (v, fallback = "") => (v === undefined || v === null ? fallback : String(v).trim());
    delivery.date = date;
    delivery.vehicleNo = text(b.vehicleNo, delivery.vehicleNo);
    delivery.driverName = text(b.driverName, delivery.driverName);
    delivery.note = text(b.note, delivery.note);
    delivery.shipToName = text(b.shipToName, delivery.shipToName);
    delivery.shipToAddress = text(b.shipToAddress, delivery.shipToAddress);
    delivery.shipToContact = text(b.shipToContact, delivery.shipToContact);
    delivery.items = newLines;
    delivery.editCount = (delivery.editCount || 0) + 1;
    delivery.editedAt = new Date();
    delivery.editedByName = actorName(req);
    delivery.editReason = text(b.reason);
    if (!delivery.publicToken) delivery.publicToken = svc.newPublicToken();

    // স্ট্যাটাস মিলিয়ে নেওয়া: পরিমাণ কমলে DELIVERED → PARTIAL, বাড়লে PARTIAL → DELIVERED।
    // হাতে "Close as delivered" করা অর্ডার (কম পরিমাণে বন্ধ) আগের অবস্থায় থাকবে।
    const from = order.status;
    const complete = order.items.every((i) => i.deliveredQty >= i.qty);
    if (from === "PARTIAL_DELIVERED" && complete) order.status = "DELIVERED";
    else if (from === "DELIVERED" && !complete) {
      const lastToDelivered = [...order.statusHistory].reverse().find((h) => h.to === "DELIVERED");
      if (lastToDelivered && /^Delivery recorded/.test(lastToDelivered.note || "")) order.status = "PARTIAL_DELIVERED";
    }
    if (order.status !== from) {
      order.statusHistory.push({ from, to: order.status, by: req.user._id, byName: actorName(req), note: `Challan ${delivery.challanNo} edited` });
    }
    order.updatedBy = req.user._id;
    await order.save();

    await writeAudit(req, { action: "ORDER_DELIVERY_EDIT", module: "MARKETING", targetId: order._id, details: { jobNo: order.jobNo, orderNo: order.orderNo, challanNo: delivery.challanNo, reason: delivery.editReason, before, after: { date, vehicleNo: delivery.vehicleNo, driverName: delivery.driverName, shipToName: delivery.shipToName, shipToAddress: delivery.shipToAddress, shipToContact: delivery.shipToContact, note: delivery.note, items: summarize(newLines) }, status: order.status } });

    const fresh = await MkOrder.findById(order._id).populate("customer").populate("buyer").populate("category", "name").populate("salesPerson", "name").populate("createdBy", "name").lean();
    res.json({ success: true, order: decorate(fresh) });
  } catch (e) { next(e); }
};

// ============ পাবলিক চালান (QR স্ক্যান; লগইন লাগে না) ============
// শুধু ওই চালানের প্রয়োজনীয় তথ্য — দাম, মোট, ইন্টারনাল নোট/স্ট্যাটাস ইত্যাদি কিছুই যায় না।
exports.publicChallan = async (req, res, next) => {
  try {
    const token = String(req.params.token || "");
    if (!svc.PUBLIC_TOKEN_RE.test(token)) return bad(res, "Challan not found", 404);
    const order = await MkOrder.findOne({ "deliveries.publicToken": token })
      .select("-statusHistory -stockIns")
      .populate("customer", "name address")
      .populate("buyer", "name")
      .populate("category", "name")
      .populate("salesPerson", "name")
      .lean();
    const d = order && (order.deliveries || []).find((x) => x.publicToken === token);
    if (!d) return bad(res, "Challan not found", 404);

    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
    res.json({
      success: true,
      order: {
        jobNo: order.jobNo, orderNo: order.orderNo, workOrderNo: order.workOrderNo, bookingNo: order.bookingNo, buyerPO: order.buyerPO,
        customerRep: order.customerRep, salesRep: order.salesRep,
        category: order.category ? { name: order.category.name } : null,
        buyer: order.buyer ? { name: order.buyer.name } : null,
        customer: order.customer ? { name: order.customer.name, address: order.customer.address } : null,
        salesPerson: order.salesPerson ? { name: order.salesPerson.name } : null,
        // আইটেম থেকে শুধু চালানে ছাপার তথ্য (দাম/পরিমাণ/স্টক নয়); _id লাগবে চালানের লাইনের সঙ্গে মেলাতে
        items: (order.items || []).map((i) => ({ _id: i._id, orderNo: i.orderNo, style: i.style, itemName: i.itemName, width: i.width, color: i.color, composition: i.composition, unit: i.unit })),
      },
      delivery: {
        date: d.date, challanNo: d.challanNo, vehicleNo: d.vehicleNo, driverName: d.driverName,
        fromName: d.fromName, fromAddress: d.fromAddress, fromPhone: d.fromPhone,
        customerAddress: d.customerAddress, shipToName: d.shipToName, shipToAddress: d.shipToAddress, shipToContact: d.shipToContact,
        note: d.note, items: d.items, publicToken: d.publicToken, editCount: d.editCount || 0, editedAt: d.editedAt,
      },
    });
  } catch (e) { next(e); }
};

// ================= Dashboard summary =================
exports.summary = async (req, res, next) => {
  try {
    const company = req.companyId;
    const today = svc.todayBD();
    const todayDate = svc.parseDate(today);
    const monthStart = svc.parseDate(`${today.slice(0, 8)}01`);
    const soon = new Date(todayDate.getTime() + 7 * 86400000);
    const activeDelivery = ["CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED"];

    const [byStatus, month, overdue, dueSoon, recent] = await Promise.all([
      MkOrder.aggregate([{ $match: { company } }, { $group: { _id: "$status", count: { $sum: 1 }, value: { $sum: "$total" } } }]),
      MkOrder.aggregate([
        { $match: { company, orderDate: { $gte: monthStart }, status: { $nin: ["DRAFT", "CANCELLED"] } } },
        { $group: { _id: "$currency", count: { $sum: 1 }, value: { $sum: "$total" } } },
      ]),
      MkOrder.countDocuments({ company, status: { $in: activeDelivery }, deliveryDate: { $lt: todayDate } }),
      MkOrder.countDocuments({ company, status: { $in: activeDelivery }, deliveryDate: { $gte: todayDate, $lte: soon } }),
      MkOrder.find({ company }).select("orderNo jobNo status total currency deliveryDate orderDate customer").populate("customer", "name").sort({ createdAt: -1 }).limit(6).lean(),
    ]);

    const statusMap = Object.fromEntries(ORDER_STATUSES.map((s) => [s, { count: 0, value: 0 }]));
    byStatus.forEach((r) => { statusMap[r._id] = { count: r.count, value: r.value }; });
    res.json({
      success: true,
      byStatus: statusMap,
      thisMonth: month.map((m) => ({ currency: m._id, count: m.count, value: m.value })),
      overdue,
      dueSoon,
      recent,
    });
  } catch (e) { next(e); }
};
