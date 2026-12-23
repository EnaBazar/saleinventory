import express from "express";
import Sale from "../models/Sale.js";
import Product from "../models/Product.js";
import Customer from "../models/Customer.js";
import { getSalesDashboardSummary } from "./salesRoutes.js";
import { getFinancialSummary } from "./financialSummaryRoutes.js";

const router = express.Router();

const getDhakaDateString = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const hasDashboardFeature = (req, feature) => {
  const role = String(req.admin?.role || "").toUpperCase();

  if (role === "ADMIN" || role === "SUPER_ADMIN") return true;

  const permission = req.admin?.permissions?.dashboard;

  return (
    permission?.enabled === true &&
    permission?.features?.[feature] === true
  );
};

const runHandler = async (handler, req, query) => {
  let statusCode = 200;
  let body;

  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      body = data;
      return this;
    },
  };

  await handler(
    { ...req, query: { ...query }, admin: req.admin },
    mockRes
  );

  if (statusCode >= 400 || !body?.success) {
    throw new Error(body?.message || "Dashboard data could not be loaded");
  }

  return body;
};

router.get("/", async (req, res) => {
  try {
    const today = getDhakaDateString();
    const [year, month] = today.split("-").map(Number);

    const rollingStart = new Date(Date.UTC(year, month - 12, 1));
    const twelveMonthStart =
      rollingStart.getUTCFullYear() +
      "-" +
      String(rollingStart.getUTCMonth() + 1).padStart(2, "0") +
      "-01";

    const yearStart = `${year}-01-01`;

    const features = {
      totalSales: hasDashboardFeature(req, "totalSales"),
      ownSalesProfit: hasDashboardFeature(req, "ownSalesProfit"),
      totalProducts: hasDashboardFeature(req, "totalProducts"),
      totalCustomers: hasDashboardFeature(req, "totalCustomers"),
      todayBusinessSummary: hasDashboardFeature(req, "todayBusinessSummary"),
      businessSummary: hasDashboardFeature(req, "businessSummary"),
      recentTransactions: hasDashboardFeature(req, "recentTransactions"),
      stockAlerts: hasDashboardFeature(req, "stockAlerts"),
    };

    const needTodaySales =
      features.totalSales || features.todayBusinessSummary;

    const tasks = [];

    if (needTodaySales) {
      tasks.push(
        runHandler(getSalesDashboardSummary, req, {
          from: today,
          to: today,
          period: "7",
        }).then((result) => ["todaySales", result])
      );
    }

    if (features.ownSalesProfit) {
      tasks.push(
        runHandler(getSalesDashboardSummary, req, {
          from: twelveMonthStart,
          to: today,
          period: "365",
        }).then((result) => ["rangeSales", result])
      );
    }

    if (features.businessSummary) {
      tasks.push(
        runHandler(getFinancialSummary, req, {
          from: yearStart,
          to: today,
        }).then((result) => ["financialSummary", result])
      );
    }

    if (features.totalProducts || features.stockAlerts) {
      tasks.push(
        Product.find({ isActive: true })
          .select("productName currentStockKg currentStockBags minimumStockKg")
          .lean()
          .then((products) => ["products", products])
      );
    }

    if (features.totalCustomers) {
      tasks.push(
        Customer.countDocuments({ isActive: true })
          .then((count) => ["customerCount", count])
      );
    }

    if (features.recentTransactions) {
      const start = new Date(`${today}T00:00:00.000+06:00`);
      const end = new Date(`${today}T23:59:59.999+06:00`);

      tasks.push(
        Sale.find({ invoiceDate: { $gte: start, $lte: end } })
          .select("invoiceNumber customerName customerId invoiceDate netSalesAmount grandTotal totalAmount paymentStatus payment_status status")
          .populate("customerId", "customerName mobile")
          .sort({ invoiceDate: -1, createdAt: -1 })
          .limit(5)
          .lean()
          .then((invoices) => ["invoices", invoices])
      );
    }

    const results = await Promise.all(tasks);
    const data = Object.fromEntries(results);

    const response = {
      success: true,
      permissions: features,
    };

    if (data.todaySales) {
      response.salesSummary = {
        today: data.todaySales.data?.today || {},
      };
    }

    if (data.rangeSales) {
      response.salesSummary = {
        ...(response.salesSummary || {}),
        overall: data.rangeSales.data?.overall || {},
        salesTrend: data.rangeSales.data?.salesTrend || [],
      };
    }

    if (data.financialSummary) {
      response.financialSummary = data.financialSummary;
    }

    if (data.products) {
      response.products = data.products;
    }

    if (typeof data.customerCount === "number") {
      response.customerCount = data.customerCount;
    }

    if (data.invoices) {
      response.invoices = data.invoices;
    }

    return res.json(response);
  } catch (error) {
    console.error("Dashboard API Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load dashboard data",
    });
  }
});

export default router;
