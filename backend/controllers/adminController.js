import * as userService from "../services/userService.js";
import Order from "../models/Order.js";
import { generateResponse } from "../config/gemini.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { MESSAGES } from "../constants/responseMessages.js";
import Redis from "ioredis";
import { redisConfig } from "../config/redis.js";

const redisSubscriber = new Redis(redisConfig);
const localSalesClients = new Set();

redisSubscriber.subscribe("sales_updates");

redisSubscriber.on("message", (channel, message) => {
  if (channel === "sales_updates") {
    localSalesClients.forEach((res) => {
      res.write(`data: ${message}\n\n`);
    });
  }
});

const getUsers = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const search = req.query.search || "";

  const status = req.query.status || "";
  const sort = req.query.sort || "";

  const result = await userService.getAllUsers(
    page,
    limit,
    search,
    status,
    sort,
  );
  res.status(HTTP_STATUS.OK).json(result);
};

const blockUser = async (req, res) => {
  const user = await userService.toggleBlockStatus(req.params.id);
  res
    .status(HTTP_STATUS.OK)
    .json({ message: MESSAGES.ADMIN.BLOCK_STATUS_UPDATED(user.status), user });
};

const updateUser = async (req, res) => {
  const user = await userService.updateUserProfile(req.params.id, req.body);
  res
    .status(HTTP_STATUS.OK)
    .json({ success: true, message: MESSAGES.ADMIN.USER_UPDATED, user });
};

const REPORT_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

const roundCurrency = (value) => Math.round((Number(value) || 0) * 100) / 100;
const paiseToRupees = (paise) => roundCurrency((Number(paise) || 0) / 100);

const getIstDateParts = (date) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const map = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    dateStr: `${map.year}-${map.month}-${map.day}`,
  };
};

const getIsoWeekKey = (dateStr) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((utc - yearStart) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
};

const getBucketKey = (date, interval) => {
  const { dateStr, year, month } = getIstDateParts(new Date(date));
  if (interval === "weekly") return getIsoWeekKey(dateStr);
  if (interval === "monthly") return `${year}-${String(month).padStart(2, "0")}`;
  if (interval === "yearly") return String(year);
  return dateStr;
};

const generateBucketKeys = (startDateStr, endDateStr, interval) => {
  const [sy, sm, sd] = startDateStr.split("-").map(Number);
  const [ey, em, ed] = endDateStr.split("-").map(Number);
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  const keys = [];
  const seen = new Set();

  while (cursor <= end) {
    const keyDateStr = cursor.toISOString().slice(0, 10);
    let key;
    if (interval === "weekly") {
      key = getIsoWeekKey(keyDateStr);
    } else if (interval === "monthly") {
      key = keyDateStr.slice(0, 7);
    } else if (interval === "yearly") {
      key = keyDateStr.slice(0, 4);
    } else {
      key = keyDateStr;
    }
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return keys;
};

const addDaysToDateStr = (dateStr, deltaDays) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  return utc.toISOString().slice(0, 10);
};

const parseReportDateRange = (startDate, endDate, interval) => {
  const todayIst = getIstDateParts(new Date()).dateStr;
  let startStr;
  let endStr;

  if (startDate && endDate) {
    startStr = startDate;
    endStr = endDate;
  } else if (startDate) {
    startStr = startDate;
    endStr = todayIst;
  } else if (endDate) {
    endStr = endDate;
    startStr = addDaysToDateStr(endDate, -29);
  } else {
    endStr = todayIst;
    switch (interval) {
      case "weekly":
        startStr = addDaysToDateStr(todayIst, -7 * 12 + 1);
        break;
      case "monthly": {
        const [y, m] = todayIst.split("-").map(Number);
        const startMonth = new Date(Date.UTC(y, m - 12, 1));
        startStr = startMonth.toISOString().slice(0, 10);
        break;
      }
      case "yearly": {
        const [y] = todayIst.split("-").map(Number);
        startStr = `${y - 4}-01-01`;
        break;
      }
      default:
        startStr = addDaysToDateStr(todayIst, -29);
    }
  }

  if (startStr > endStr) {
    const tmp = startStr;
    startStr = endStr;
    endStr = tmp;
  }

  const rangeStart = new Date(`${startStr}T00:00:00.000${IST_OFFSET}`);
  const rangeEnd = new Date(`${endStr}T23:59:59.999${IST_OFFSET}`);
  const durationMs = rangeEnd.getTime() - rangeStart.getTime() + 1;
  const prevRangeEnd = new Date(rangeStart.getTime() - 1);
  const prevRangeStart = new Date(rangeStart.getTime() - durationMs);

  return {
    startStr,
    endStr,
    rangeStart,
    rangeEnd,
    prevRangeStart,
    prevRangeEnd,
  };
};

const calcPercentChange = (current, previous) => {
  if (!previous || previous === 0) return current > 0 ? 100 : 0;
  return roundCurrency(((current - previous) / previous) * 100);
};

const computeSalesMetrics = (
  orders,
  { startStr, endStr, interval = "daily", componentType = "all" } = {},
) => {
  let grossSalesPaise = 0;
  let productDiscountPaise = 0;
  let couponDiscountPaise = 0;
  let refundedAmountPaise = 0;
  let cancelledAmountPaise = 0;
  let shippingChargesPaise = 0;
  let taxAmountPaise = 0;

  let activePaidOrdersCount = 0;
  let paidOrdersCount = 0;
  let refundedOrdersCount = 0;
  let cancelledOrdersCount = 0;
  let totalProductsSold = 0;
  let totalItemsOrdered = 0;

  const uniqueCustomers = new Set();
  const statusMap = new Map();
  const paymentMap = new Map();
  const couponMap = new Map();
  const productMap = new Map();
  const categoryMap = new Map();
  const componentMap = new Map();
  const productTypeMap = new Map([
    ["Catalog Product", { type: "Catalog Product", totalSold: 0, revenuePaise: 0 }],
    ["Custom Build", { type: "Custom Build", totalSold: 0, revenuePaise: 0 }],
    ["AI Build", { type: "AI Build", totalSold: 0, revenuePaise: 0 }],
  ]);

  const bucketKeys =
    startStr && endStr ? generateBucketKeys(startStr, endStr, interval) : [];
  const timeSeriesMap = new Map();
  for (const key of bucketKeys) {
    timeSeriesMap.set(key, {
      _id: key,
      dailyOrders: 0,
      grossSalesPaise: 0,
      discountPaise: 0,
      refundPaise: 0,
      shippingPaise: 0,
      taxPaise: 0,
      netRevenuePaise: 0,
    });
  }

  const orderRows = [];

  for (const order of orders) {
    const status = order.status || "Pending";
    statusMap.set(status, (statusMap.get(status) || 0) + 1);

    const isOrderPaid = Boolean(order.isPaid);
    const items = order.orderItems || [];
    const paymentKey = order.paymentMethod || "Unknown";

    if (!paymentMap.has(paymentKey)) {
      paymentMap.set(paymentKey, {
        method: paymentKey,
        totalOrders: 0,
        paidOrders: 0,
        unpaidOrders: 0,
        collectedRevenuePaise: 0,
        pendingAmountPaise: 0,
      });
    }
    const paymentEntry = paymentMap.get(paymentKey);
    paymentEntry.totalOrders += 1;

    // Pre-compute effective item prices across the whole order so coupon
    // pro-rating matches calculateRefundAmount in orderService.js.
    const itemCalcs = items.map((item) => {
      const qty = Number(item.qty) || 0;
      const unitPrice = Number(item.price) || 0;
      const discountPct = Number(item.discount) || 0;
      const itemGross = unitPrice * qty;
      const itemOfferDiscount = itemGross * (discountPct / 100);
      const itemAfterOffer = itemGross - itemOfferDiscount;
      return {
        item,
        qty,
        itemGross,
        itemOfferDiscount,
        itemAfterOffer,
      };
    });

    const orderTotalAfterOffer = itemCalcs.reduce(
      (sum, c) => sum + c.itemAfterOffer,
      0,
    );
    // order.couponDiscount is stored in RUPEES in MongoDB; convert to paise
    const orderCouponPaise = Math.round((Number(order.couponDiscount) || 0) * 100);
    const orderShippingPaise = Number(order.shippingPrice) || 0;
    const orderTaxPaise = Number(order.taxPrice) || 0;

    let orderGrossPaise = 0;
    let orderProductDiscountPaise = 0;
    let orderCouponUsedPaise = 0;
    let orderRefundPaise = 0;
    let orderCancelledPaise = 0;
    let orderKeptQty = 0;
    let orderTotalQty = 0;
    let hasNonCancelledItem = false;
    let hasRefundedItem = false;
    let hasKeptItem = false;

    for (const calc of itemCalcs) {
      const { item, qty, itemGross, itemOfferDiscount, itemAfterOffer } = calc;
      const itemCouponShare =
        orderTotalAfterOffer > 0 && orderCouponPaise > 0
          ? orderCouponPaise * (itemAfterOffer / orderTotalAfterOffer)
          : 0;
      const itemNet = itemAfterOffer - itemCouponShare;
      const itemStatus = item.status || "Active";

      orderTotalQty += qty;

      if (itemStatus === "Cancelled" || status === "Cancelled") {
        orderCancelledPaise += itemNet;
        continue;
      }

      hasNonCancelledItem = true;
      orderGrossPaise += itemGross;
      orderProductDiscountPaise += itemOfferDiscount;
      orderCouponUsedPaise += itemCouponShare;

      if (
        itemStatus === "Returned" ||
        itemStatus === "Return Approved" ||
        status === "Return Approved"
      ) {
        hasRefundedItem = true;
        orderRefundPaise += itemNet;
        continue;
      }

      hasKeptItem = true;
      orderKeptQty += qty;

      if (isOrderPaid) {
        totalProductsSold += qty;
        totalItemsOrdered += qty;

        const isAiBuild = Boolean(item.isAiBuild);
        const isCustomBuild = Boolean(item.isCustomBuild);
        const itemType = isAiBuild
          ? "AI Build"
          : isCustomBuild
            ? "Custom Build"
            : "Catalog Product";

        const typeEntry = productTypeMap.get(itemType);
        typeEntry.totalSold += qty;
        typeEntry.revenuePaise += itemNet;

        // Top Products: separate catalog products, custom builds, and AI builds
        const prodIdStr = item.product?._id
          ? item.product._id.toString()
          : item.product
            ? item.product.toString()
            : null;
        const productKey = prodIdStr
          ? `product:${prodIdStr}`
          : `${itemType.toLowerCase().replace(/\s+/g, "-")}:${item.name}`;

        if (!productMap.has(productKey)) {
          productMap.set(productKey, {
            _id: prodIdStr || productKey,
            name: item.name,
            type: itemType,
            totalSold: 0,
            grossRevenuePaise: 0,
            revenuePaise: 0,
          });
        }
        const prodEntry = productMap.get(productKey);
        prodEntry.totalSold += qty;
        prodEntry.grossRevenuePaise += itemGross;
        prodEntry.revenuePaise += itemNet;

        // Top Categories: include Custom & AI PC Builds instead of dropping them
        const categoryName = isAiBuild
          ? "AI PC Builds"
          : isCustomBuild
            ? "Custom PC Builds"
            : item.product?.category?.name || "Uncategorized";
        if (!categoryMap.has(categoryName)) {
          categoryMap.set(categoryName, {
            _id: categoryName,
            totalSold: 0,
            revenuePaise: 0,
          });
        }
        const catEntry = categoryMap.get(categoryName);
        catEntry.totalSold += qty;
        catEntry.revenuePaise += itemNet;

        // Top Components
        const components = item.components || {};
        for (const [compKey, compVal] of Object.entries(components)) {
          if (!compVal || !compVal.name) continue;
          if (
            componentType !== "all" &&
            compKey.toLowerCase() !== componentType.toLowerCase()
          ) {
            continue;
          }
          if (!componentMap.has(compVal.name)) {
            componentMap.set(compVal.name, {
              _id: compVal.name,
              category: compKey,
              totalSold: 0,
            });
          }
          componentMap.get(compVal.name).totalSold += qty;
        }
      }
    }

    const orderIsCancelled = status === "Cancelled" || !hasNonCancelledItem;
    cancelledAmountPaise += orderCancelledPaise;
    if (orderIsCancelled) {
      cancelledOrdersCount += 1;
    }

    const orderShippingEffective =
      isOrderPaid && hasNonCancelledItem ? orderShippingPaise : 0;
    const orderTaxEffective =
      isOrderPaid && hasNonCancelledItem ? orderTaxPaise : 0;
    const orderNetRevenuePaise = isOrderPaid
      ? orderGrossPaise -
        orderProductDiscountPaise -
        orderCouponUsedPaise -
        orderRefundPaise +
        orderShippingEffective +
        orderTaxEffective
      : 0;

    if (isOrderPaid) {
      paidOrdersCount += 1;
      paymentEntry.paidOrders += 1;
      paymentEntry.collectedRevenuePaise += orderNetRevenuePaise;

      if (hasRefundedItem) {
        refundedOrdersCount += 1;
      }

      if (hasKeptItem) {
        activePaidOrdersCount += 1;
        if (order.user) {
          uniqueCustomers.add(order.user.toString());
        }
      }

      grossSalesPaise += orderGrossPaise;
      productDiscountPaise += orderProductDiscountPaise;
      couponDiscountPaise += orderCouponUsedPaise;
      refundedAmountPaise += orderRefundPaise;
      shippingChargesPaise += orderShippingEffective;
      taxAmountPaise += orderTaxEffective;

      // Coupon performance breakdown
      if (orderCouponUsedPaise > 0) {
        const couponCode = order.coupon?.code || "UNKNOWN";
        if (!couponMap.has(couponCode)) {
          couponMap.set(couponCode, {
            code: couponCode,
            usageCount: 0,
            totalDiscountPaise: 0,
            orderRevenuePaise: 0,
          });
        }
        const couponEntry = couponMap.get(couponCode);
        couponEntry.usageCount += 1;
        couponEntry.totalDiscountPaise += orderCouponUsedPaise;
        couponEntry.orderRevenuePaise += orderNetRevenuePaise;
      }

      // Time-series bucket
      if (startStr && endStr) {
        const key = getBucketKey(order.createdAt, interval);
        if (!timeSeriesMap.has(key)) {
          timeSeriesMap.set(key, {
            _id: key,
            dailyOrders: 0,
            grossSalesPaise: 0,
            discountPaise: 0,
            refundPaise: 0,
            shippingPaise: 0,
            taxPaise: 0,
            netRevenuePaise: 0,
          });
        }
        const bucket = timeSeriesMap.get(key);
        if (hasKeptItem) bucket.dailyOrders += 1;
        bucket.grossSalesPaise += orderGrossPaise;
        bucket.discountPaise += orderProductDiscountPaise + orderCouponUsedPaise;
        bucket.refundPaise += orderRefundPaise;
        bucket.shippingPaise += orderShippingEffective;
        bucket.taxPaise += orderTaxEffective;
        bucket.netRevenuePaise += orderNetRevenuePaise;
      }
    } else if (!orderIsCancelled) {
      paymentEntry.unpaidOrders += 1;
      paymentEntry.pendingAmountPaise += Number(order.totalPrice) || 0;
    }

    orderRows.push({
      orderId: order.orderId,
      createdAt: order.createdAt,
      paidAt: order.paidAt || null,
      customerName: order.userName || "",
      customerEmail: order.userEmail || "",
      paymentMethod: paymentKey,
      isPaid: isOrderPaid,
      status,
      itemsQty: orderTotalQty,
      keptQty: orderKeptQty,
      grossAmount: paiseToRupees(orderGrossPaise),
      productDiscount: paiseToRupees(orderProductDiscountPaise),
      couponCode: order.coupon?.code || "",
      couponDiscount: paiseToRupees(orderCouponUsedPaise),
      shippingAmount: paiseToRupees(
        orderIsCancelled ? 0 : orderShippingPaise,
      ),
      taxAmount: paiseToRupees(orderIsCancelled ? 0 : orderTaxPaise),
      refundAmount: paiseToRupees(orderRefundPaise),
      cancelledAmount: paiseToRupees(orderCancelledPaise),
      netAmount: isOrderPaid
        ? paiseToRupees(orderNetRevenuePaise)
        : 0,
      orderTotal: paiseToRupees(order.totalPrice),
      transactionId: order.paymentResult?.id || "",
    });
  }

  const netProductSalesPaise =
    grossSalesPaise -
    productDiscountPaise -
    couponDiscountPaise -
    refundedAmountPaise;
  const totalDiscountPaise = productDiscountPaise + couponDiscountPaise;
  const netRevenuePaise =
    netProductSalesPaise + shippingChargesPaise + taxAmountPaise;

  const grossSales = paiseToRupees(grossSalesPaise);
  const productDiscount = paiseToRupees(productDiscountPaise);
  const couponDiscount = paiseToRupees(couponDiscountPaise);
  const totalDiscount = paiseToRupees(totalDiscountPaise);
  const totalRefundedAmount = paiseToRupees(refundedAmountPaise);
  const cancelledAmount = paiseToRupees(cancelledAmountPaise);
  const netProductSales = paiseToRupees(netProductSalesPaise);
  const shippingCharges = paiseToRupees(shippingChargesPaise);
  const taxAmount = paiseToRupees(taxAmountPaise);
  const netRevenue = paiseToRupees(netRevenuePaise);

  const avgOrderValue =
    activePaidOrdersCount > 0
      ? paiseToRupees(netRevenuePaise / activePaidOrdersCount)
      : 0;
  const avgItemsPerOrder =
    activePaidOrdersCount > 0
      ? roundCurrency(totalItemsOrdered / activePaidOrdersCount)
      : 0;
  const returnRate =
    paidOrdersCount > 0
      ? roundCurrency((refundedOrdersCount / paidOrdersCount) * 100)
      : 0;
  const cancellationRate =
    orders.length > 0
      ? roundCurrency((cancelledOrdersCount / orders.length) * 100)
      : 0;

  const salesOverTime = Array.from(timeSeriesMap.values())
    .sort((a, b) => a._id.localeCompare(b._id))
    .map((b) => ({
      _id: b._id,
      dailyOrders: b.dailyOrders,
      grossSales: paiseToRupees(b.grossSalesPaise),
      discounts: paiseToRupees(b.discountPaise),
      refunds: paiseToRupees(b.refundPaise),
      shipping: paiseToRupees(b.shippingPaise),
      tax: paiseToRupees(b.taxPaise),
      dailyRevenue: paiseToRupees(b.netRevenuePaise),
    }));

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenuePaise - a.revenuePaise)
    .slice(0, 10)
    .map((p) => ({
      _id: p._id,
      name: p.name,
      type: p.type,
      totalSold: p.totalSold,
      grossRevenue: paiseToRupees(p.grossRevenuePaise),
      revenue: paiseToRupees(p.revenuePaise),
    }));

  const topCategories = Array.from(categoryMap.values())
    .sort((a, b) => b.revenuePaise - a.revenuePaise)
    .slice(0, 10)
    .map((c) => ({
      _id: c._id,
      totalSold: c.totalSold,
      revenue: paiseToRupees(c.revenuePaise),
    }));

  const topComponents = Array.from(componentMap.values())
    .sort((a, b) => b.totalSold - a.totalSold)
    .slice(0, 10);

  const productTypeBreakdown = Array.from(productTypeMap.values()).map((t) => ({
    type: t.type,
    totalSold: t.totalSold,
    revenue: paiseToRupees(t.revenuePaise),
    sharePct:
      netProductSalesPaise > 0
        ? roundCurrency((t.revenuePaise / netProductSalesPaise) * 100)
        : 0,
  }));

  const paymentMethodBreakdown = Array.from(paymentMap.values())
    .sort((a, b) => b.collectedRevenuePaise - a.collectedRevenuePaise)
    .map((p) => ({
      method: p.method,
      totalOrders: p.totalOrders,
      paidOrders: p.paidOrders,
      unpaidOrders: p.unpaidOrders,
      collectedRevenue: paiseToRupees(p.collectedRevenuePaise),
      pendingAmount: paiseToRupees(p.pendingAmountPaise),
    }));

  const couponStats = Array.from(couponMap.values())
    .sort((a, b) => b.totalDiscountPaise - a.totalDiscountPaise)
    .map((c) => ({
      code: c.code,
      usageCount: c.usageCount,
      totalDiscount: paiseToRupees(c.totalDiscountPaise),
      orderRevenue: paiseToRupees(c.orderRevenuePaise),
    }));

  const orderStatusStats = Array.from(statusMap.entries())
    .map(([id, count]) => ({ _id: id, count }))
    .sort((a, b) => b.count - a.count);

  return {
    stats: {
      // Industry-standard reconciliation waterfall
      grossSales,
      productDiscount,
      couponDiscount,
      totalDiscount,
      totalRefundedAmount,
      netProductSales,
      shippingCharges,
      taxAmount,
      netRevenue,
      // Keep totalRevenue aligned with netRevenue for backwards compatibility
      totalRevenue: netRevenue,
      // Order & customer KPIs
      totalAllOrders: orders.length,
      totalPaidOrders: paidOrdersCount,
      totalOrders: activePaidOrdersCount,
      totalRefundedOrders: refundedOrdersCount,
      cancelledOrders: cancelledOrdersCount,
      cancelledAmount,
      totalProductsSold,
      uniqueCustomers: uniqueCustomers.size,
      avgOrderValue,
      avgItemsPerOrder,
      returnRate,
      cancellationRate,
    },
    salesOverTime,
    topProducts,
    topCategories,
    topComponents,
    productTypeBreakdown,
    paymentMethodBreakdown,
    couponStats,
    orderStatusStats,
    orders: orderRows,
  };
};

const getSalesReport = async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      interval = "daily",
      componentType = "all",
    } = req.query;

    const validInterval = ["daily", "weekly", "monthly", "yearly"].includes(
      interval,
    )
      ? interval
      : "daily";

    const {
      startStr,
      endStr,
      rangeStart,
      rangeEnd,
      prevRangeStart,
      prevRangeEnd,
    } = parseReportDateRange(startDate, endDate, validInterval);

    const [currentOrders, prevOrders] = await Promise.all([
      Order.find({
        createdAt: { $gte: rangeStart, $lte: rangeEnd },
      })
        .populate("coupon", "code")
        .populate({
          path: "orderItems.product",
          select: "category",
          populate: { path: "category", select: "name" },
        })
        .sort({ createdAt: -1 })
        .lean(),
      Order.find({
        createdAt: { $gte: prevRangeStart, $lte: prevRangeEnd },
        isPaid: true,
      })
        .select(
          "user status isPaid totalPrice shippingPrice taxPrice couponDiscount orderItems.price orderItems.qty orderItems.discount orderItems.status",
        )
        .lean(),
    ]);

    const report = computeSalesMetrics(currentOrders, {
      startStr,
      endStr,
      interval: validInterval,
      componentType,
    });
    const prevReport = computeSalesMetrics(prevOrders);

    const comparison = {
      prevNetRevenue: prevReport.stats.netRevenue,
      prevTotalOrders: prevReport.stats.totalOrders,
      prevAvgOrderValue: prevReport.stats.avgOrderValue,
      revenueChangePct: calcPercentChange(
        report.stats.netRevenue,
        prevReport.stats.netRevenue,
      ),
      ordersChangePct: calcPercentChange(
        report.stats.totalOrders,
        prevReport.stats.totalOrders,
      ),
      aovChangePct: calcPercentChange(
        report.stats.avgOrderValue,
        prevReport.stats.avgOrderValue,
      ),
    };

    res.status(HTTP_STATUS.OK).json({
      success: true,
      meta: {
        startDate: startStr,
        endDate: endStr,
        interval: validInterval,
        timezone: REPORT_TIMEZONE,
        generatedAt: new Date().toISOString(),
      },
      ...report,
      comparison,
    });
  } catch (error) {
    console.error("Sales report error:", error);
    res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: "Failed to generate sales report. Please try again.",
    });
  }
};

const getSalesInsights = async (req, res) => {
  try {
    const { stats = {}, topProducts = [], salesOverTime = [], meta = {} } =
      req.body;

    const productNames = topProducts
      .slice(0, 5)
      .map((p) => p.name)
      .join(", ");

    const nonZeroPoints = salesOverTime.filter((p) => p.dailyRevenue > 0);
    const salesTrend =
      salesOverTime.length > 1
        ? salesOverTime[salesOverTime.length - 1].dailyRevenue >
          salesOverTime[0].dailyRevenue
          ? "increasing"
          : salesOverTime[salesOverTime.length - 1].dailyRevenue <
              salesOverTime[0].dailyRevenue
            ? "decreasing"
            : "stable"
        : "stable";

    const periodLabel =
      meta.startDate && meta.endDate
        ? `${meta.startDate} to ${meta.endDate}`
        : `the selected ${meta.interval || "daily"} period`;

    const prompt = `
      Analyze this PC store sales data for ${periodLabel} and give 3 distinct, concise, action-oriented insights (max 1 sentence each, bullet points).
      Data:
      - Gross Sales: ₹${stats.grossSales ?? stats.totalRevenue ?? 0}
      - Net Revenue: ₹${stats.netRevenue ?? stats.totalRevenue ?? 0}
      - Discounts (Product + Coupon): ₹${stats.totalDiscount ?? 0}
      - Refunds: ₹${stats.totalRefundedAmount ?? 0} (Return Rate: ${stats.returnRate ?? 0}%)
      - Cancellation Rate: ${stats.cancellationRate ?? 0}%
      - Active Paid Orders: ${stats.totalOrders ?? 0}
      - Avg Order Value: ₹${stats.avgOrderValue ?? 0}
      - Top Selling Products: ${productNames || "None"}
      - Active Sales Days/Buckets: ${nonZeroPoints.length} of ${salesOverTime.length}
      - Recent Trend: Sales are ${salesTrend} across ${periodLabel}.

      Return ONLY the insights in plain text bullet points. No intro.
    `;

    const insights = await generateResponse(prompt);

    res.status(HTTP_STATUS.OK).json({ success: true, insights });
  } catch (error) {
    console.error("AI Insight Error:", error);
    res
      .status(HTTP_STATUS.INTERNAL_SERVER_ERROR)
      .json({ success: false, message: MESSAGES.ADMIN.INSIGHTS_FAILURE });
  }
};

const streamSalesUpdates = (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  localSalesClients.add(res);

  res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);

  req.on("close", () => {
    localSalesClients.delete(res);
  });
};

export {
  getUsers,
  blockUser,
  updateUser,
  getSalesReport,
  getSalesInsights,
  streamSalesUpdates,
};
