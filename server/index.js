
import dns from "node:dns";
import "dotenv/config";
// IMPORTANT: Configure DNS before loading Mongoose
dns.setServers(["8.8.8.8", "8.8.4.4"]);

import customerRoutes from "./routes/customerRoutes.js";
import supplierRoutes from "./routes/supplierRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import lotRoutes from "./routes/lotRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import requireAdmin from "./middleware/requireAdmin.js";
import requirePermission from "./middleware/requirePermission.js";
import managerRoutes from "./routes/managerRoutes.js";
import activityRoutes from "./routes/activityRoutes.js";
import salesRoutes from "./routes/salesRoutes.js";
import salesReturnRoutes from "./routes/salesReturnRoutes.js";
import commissionRoutes from "./routes/commissionRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import businessOverviewRoutes from "./routes/businessOverviewRoutes.js";
import stockOutRoutes from "./routes/stockOutRoutes.js";
import accountRoutes from "./routes/accountRoutes.js";
import loanProviderRoutes from "./routes/loanProviderRoutes.js";
import loanRoutes from "./routes/loanRoutes.js";
import loanStatementRoutes from "./routes/loanStatementRoutes.js";
import expenseCategoryRoutes from "./routes/expenseCategoryRoutes.js";
import expenseRoutes from "./routes/expenseRoutes.js";
import financialSummaryRoutes from "./routes/financialSummaryRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import ownerCapitalRoutes from "./routes/ownerCapitalRoutes.js";
import mokamPurchaseRoutes from "./routes/mokam/mokamPurchaseRoutes.js";
import mokamChalanRoutes from "./routes/mokam/mokamChalanRoutes.js";
import mokamFarmerRoutes from "./routes/mokam/mokamFarmerRoutes.js";
import mokamPurchaseNewRoutes from "./routes/mokam/mokamPurchaseNewRoutes.js";
import mokamAccountRoutes from "./routes/mokam/mokamAccountRoutes.js";
import mokamAccountCategoryRoutes from "./routes/mokam/mokamAccountCategoryRoutes.js";
import mokamMasterInvoiceRoutes from "./routes/mokam/mokamMasterInvoiceRoutes.js";
import aiAgentRoutes from "./modules/ai-agent/aiAgent.routes.js";

// Load packages only after DNS configuration
const express = (await import("express")).default;
const cors = (await import("cors")).default;
const dotenv = (await import("dotenv")).default;
const cookieParser = (await import("cookie-parser")).default;
const mongoose = (await import("mongoose")).default;

dotenv.config();

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Authentication Routes
app.use("/api/auth", authRoutes);

// Manager Management (Admin / Super Admin only)
app.use("/api/managers", requireAdmin, managerRoutes);

// Existing API Routes with backend module permission checks
app.use("/api/customers", requireAdmin, requirePermission("customers"), customerRoutes);
app.use("/api/suppliers", requireAdmin, requirePermission("suppliers"), supplierRoutes);
app.use("/api/products", requireAdmin, requirePermission("products"), productRoutes);
app.use("/api/categories", requireAdmin, requirePermission("categories"), categoryRoutes);
app.use("/api/lots", requireAdmin, requirePermission("inventory"), lotRoutes);
app.use("/api/activities", requireAdmin, requirePermission("activityLog"), activityRoutes);
app.use("/api/sales", requireAdmin, requirePermission("sales"), salesRoutes);
app.use("/api/sales-returns", requireAdmin, requirePermission("sales"), salesReturnRoutes);
app.use("/api/commission", requireAdmin, requirePermission("commission"), commissionRoutes);
app.use("/api/reports", requireAdmin, requirePermission("reports"), reportRoutes);
app.use("/api/business-overview", requireAdmin, requirePermission("businessOverview"), businessOverviewRoutes);
app.use("/api/stock-outs", requireAdmin, requirePermission("inventory"), stockOutRoutes);
app.use("/api/loans/providers", requireAdmin, requirePermission("loanManagement"), loanProviderRoutes);
app.use("/api/loans", requireAdmin, requirePermission("loanManagement"), loanRoutes);
app.use("/api/loans", requireAdmin, requirePermission("loanManagement"), loanStatementRoutes);
app.use("/api/expense-categories", requireAdmin, requirePermission("expenses"), expenseCategoryRoutes);
app.use("/api/expenses", requireAdmin, requirePermission("expenses"), expenseRoutes);
app.use(
  "/api/financial-summary",
  requireAdmin,
  requirePermission("dailyCashBook"),
  financialSummaryRoutes
);
app.use("/api/dashboard", requireAdmin, dashboardRoutes);
app.use("/api/mokam-purchase", requireAdmin, requirePermission("mokamPurchase"), mokamPurchaseRoutes);
app.use("/api/owner-capital", requireAdmin, requirePermission("accounts"), ownerCapitalRoutes);
// Accounting Routes
app.use("/api/accounts", requireAdmin, requirePermission("accounts"), accountRoutes);
app.use("/api/mokam-purchase", requireAdmin, requirePermission("mokamPurchase"), mokamPurchaseRoutes);
app.use("/api/mokam-challans", requireAdmin, requirePermission("mokamPurchase"), mokamChalanRoutes);
app.use("/api/mokam-farmers", requireAdmin, requirePermission("mokamPurchase"), mokamFarmerRoutes);
app.use("/api/mokam-purchase-new", requireAdmin, requirePermission("mokamPurchase"), mokamPurchaseNewRoutes);
app.use(
  "/api/mokam-accounts",
  requireAdmin,
  requirePermission("mokamAccounts"),
  mokamAccountRoutes
);

// AI Agent Routes
app.use("/api/ai-agent", requireAdmin, aiAgentRoutes);
app.use(
  "/api/mokam-account-categories",
  requireAdmin,
  requirePermission("mokamAccounts"),
  mokamAccountCategoryRoutes
);
app.use(
  "/api/mokam-master-invoices",
  requireAdmin,
  requirePermission("mokamPurchase"),
  mokamMasterInvoiceRoutes
);
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Universal ERP API is running",
  });
});

const PORT = process.env.PORT || 5000;

try {
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000,
  });

  console.log("MongoDB Atlas Connected Successfully");

  app.listen(PORT, () => {
    console.log(`ERP Server running on port ${PORT}`);
  });
} catch (error) {
  console.log("\n===== MONGODB CONNECTION DETAILS =====");
  console.log("Main Error:", error.message);

  const topology = error.reason || error.cause;
  const servers = topology?.servers;

  if (servers instanceof Map) {
    for (const [address, server] of servers) {
      console.log("\nServer:", address);
      console.log("Server Type:", server.type);
      console.log("Server Error:", server.error?.message || "No error details");
    }
  }

  console.log("======================================");
  process.exit(1);
}


