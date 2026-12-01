import express from "express";
import requirePermission from "../middleware/requirePermission.js";
import Sale from "../models/Sale.js";
import SalesReturn from "../models/SalesReturn.js";
import Lot from "../models/Lot.js";
import Expense from "../models/Expense.js";
import Account from "../models/Account.js";
import AccountLedger from "../models/AccountLedger.js";
import Customer from "../models/Customer.js";
import CustomerLedger from "../models/CustomerLedger.js";
import Supplier from "../models/Supplier.js";
import SupplierLedger from "../models/SupplierLedger.js";
import Product from "../models/Product.js";
import LoanProvider from "../models/LoanProvider.js";
import LoanTransaction from "../models/LoanTransaction.js";
import CommissionInvoice from "../models/CommissionInvoice.js";



const router = express.Router();
const BD = "+06:00";
const n = (v) => Number(v || 0);
const r2 = (v) => Number(n(v).toFixed(2));

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const [y, m, d] = value.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
}
function dateRange(start, end) {
  return {
    $gte: new Date(`${start}T00:00:00.000${BD}`),
    $lt: new Date(new Date(`${end}T00:00:00.000${BD}`).getTime() + 86400000),
  };
}
function escapeRegex(value) {
  return String(value || "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function ownSaleParts(sale) {
  const items = sale.items || [];
  const own = items.filter((x) => x.stockType === "OWN");
  const allProduct = items.reduce((s, x) => s + n(x.productTotal), 0);
  const ownProduct = own.reduce((s, x) => s + n(x.productTotal), 0);
  const ownLabour = own.reduce((s, x) => s + n(x.labourTotal), 0);
  const ownCost = own.reduce((s, x) => s + n(x.costTotal), 0);
  const ownCom = own.reduce((s, x) => s + n(x.commissionTotal), 0);
  const ratio = allProduct > 0 ? ownProduct / allProduct : 0;
  return {
    ownSales: ownProduct + ownLabour,
    ownCost,
    ownProfit: ownProduct - ownCost + ownCom - n(sale.otherCost) * ratio - n(sale.discount) * ratio,
    commissionIncome: items.filter((x) => x.stockType === "COMMISSION").reduce((s, x) => s + n(x.commissionCost), 0),
  };
}

router.get("/", requirePermission("businessOverview", "view"), async (req, res) => {
  try {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
    const startDate = String(req.query.startDate || `${today.slice(0, 7)}-01`);
    const endDate = String(req.query.endDate || today);
    const search = String(req.query.search || "").trim();

    if (!validDate(startDate) || !validDate(endDate) || startDate > endDate) {
      return res.status(400).json({ success: false, message: "সঠিক তারিখ নির্বাচন করুন" });
    }

    const range = dateRange(startDate, endDate);
    const [sales, returns, purchases, expenses, accounts, accountBalances,
      customers, customerLedgers, suppliers, supplierLedgers, stockLots,
      loanProviders, loanTransactions, productCount,commissionInvoices,] = await Promise.all([
     
        Sale.find({ status: "COMPLETED", invoiceDate: range }).select("invoiceNumber customerName customerMobile invoiceDate grandTotal paidAmount dueAmount otherCost discount items").sort({ invoiceDate: -1 }).lean(),
SalesReturn.find({ status: "COMPLETED", returnDate: range })
  .select("saleId returnNumber invoiceNumber customerName returnDate returnAmount refundAmount items"),
      Lot.find({ lotType: "PURCHASE", $or: [{ purchaseDate: range }, { "returnHistory.returnDate": range }] }).select("lotCode productName supplierId stockType purchaseDate bagsReceived totalWeightKg totalPurchaseAmount returnHistory").sort({ purchaseDate: -1 }).lean(),
      Expense.find({ expenseDate: range }).select("voucherNumber categoryName accountName amount expenseDate description").sort({ expenseDate: -1 }).lean(),
      Account.find({ isActive: { $ne: false } }).lean(),
      AccountLedger.aggregate([
        { $match: { isVoided: { $ne: true } } },
        { $group: { _id: "$accountId", balance: { $sum: { $cond: [{ $eq: ["$direction", "IN"] }, "$amount", { $multiply: ["$amount", -1] }] } }, count: { $sum: 1 } } },
      ]),
      Customer.find({ isActive: { $ne: false } }).select("customerName companyName mobile openingBalance").lean(),
      CustomerLedger.aggregate([
        { $match: { isVoided: { $ne: true } } },
        { $group: { _id: "$customerId", debit: { $sum: "$debit" }, credit: { $sum: "$credit" } } },
      ]),
      Supplier.find({ isActive: { $ne: false } }).select("supplierName companyName mobile openingBalance").lean(),
      SupplierLedger.aggregate([
        { $match: { $or: [{ type: { $nin: ["PAYMENT", "COMMISSION_INVOICE"] } }, { isVoided: { $ne: true } }] } },
        { $group: { _id: "$supplierId", debit: { $sum: "$debit" }, credit: { $sum: "$credit" } } },
      ]),
      Lot.find({ status: { $in: ["ACTIVE", "COMPLETED"] }, stockType: "OWN", remainingWeightKg: { $gt: 0 } }).select("remainingWeightKg remainingBags purchasePricePerKg").lean(),
      LoanProvider.find({ isActive: { $ne: false } }).select("providerName providerType openingBalance").lean(),
      LoanTransaction.find({ isVoided: { $ne: true } }).select("providerId transactionType principalAmount transactionDate").lean(),
      Product.countDocuments({ isActive: { $ne: false } }),
      CommissionInvoice.find({
  status: "COMPLETED",
  invoiceDate: range,
}).lean(),
    ]);

    // ========================================
// ORIGINAL SALES FOR RETURN PROFIT ADJUSTMENT
// ========================================

const returnSaleIds = [
  ...new Set(
    returns
      .map((ret) => String(ret.saleId || ""))
      .filter(Boolean)
  ),
];

const originalReturnSales = returnSaleIds.length
  ? await Sale.find({
      _id: { $in: returnSaleIds },
      status: "COMPLETED",
    })
      .select("otherCost discount items")
      .lean()
  : [];

const originalReturnSaleMap = new Map(
  originalReturnSales.map((sale) => [
    String(sale._id),
    sale,
  ])
);
    const grossSales = sales.reduce((s, x) => s + n(x.grandTotal), 0);
   // ========================================
// COMMISSION LOT PROFIT
// Same calculation as Commission Reports
// ========================================

const commissionLotIds = commissionInvoices.map(
  (invoice) => invoice.lotId
);

const commissionSales = commissionLotIds.length
  ? await Sale.find({
      status: "COMPLETED",
      "items.lotId": { $in: commissionLotIds },
    })
      .select("grandTotal items")
      .lean()
  : [];

const commissionLotSaleMap = new Map();

const commissionLotIdSet = new Set(
  commissionLotIds.map((id) => String(id))
);

for (const sale of commissionSales) {
  const saleItems = sale.items || [];

  const invoiceLineTotal = saleItems.reduce(
    (sum, item) => sum + n(item.lineTotal),
    0
  );

  if (invoiceLineTotal <= 0) continue;

  const grandTotal = n(sale.grandTotal);

  for (const item of saleItems) {
    const currentLotId = String(item.lotId);

    if (!commissionLotIdSet.has(currentLotId)) {
      continue;
    }

    const lineTotal = n(item.lineTotal);
    const labourTotal = n(item.labourTotal);

    const allocatedSaleAmount =
      (grandTotal * lineTotal) / invoiceLineTotal;

    if (!commissionLotSaleMap.has(currentLotId)) {
      commissionLotSaleMap.set(currentLotId, {
        saleAmount: 0,
        saleLabour: 0,
      });
    }

    const lotData = commissionLotSaleMap.get(currentLotId);

    lotData.saleAmount += allocatedSaleAmount;
    lotData.saleLabour += labourTotal;
  }
}

const commissionLotProfit = r2(
  commissionInvoices.reduce((total, invoice) => {
    const lotSale =
      commissionLotSaleMap.get(String(invoice.lotId)) || {
        saleAmount: 0,
        saleLabour: 0,
      };

    const profit =
      lotSale.saleAmount -
      lotSale.saleLabour -
      n(invoice.grossAmount) +
      n(invoice.commissionCost);

    return total + profit;
  }, 0)
);
   
    const ownProfitBeforeReturns = sales.reduce((s, x) => s + ownSaleParts(x).ownProfit, 0);
    const commissionIncome = sales.reduce((s, x) => s + ownSaleParts(x).commissionIncome, 0);
    const returnAmount = returns.reduce((s, x) => s + n(x.returnAmount), 0);
// ========================================
// RETURN PROFIT ADJUSTMENT
// SAME FORMULA AS ORIGINAL OWN SALE PROFIT
// ========================================

const returnProfitAdjustment = returns.reduce(
  (total, ret) => {
    const originalSale = originalReturnSaleMap.get(
      String(ret.saleId)
    );

    if (!originalSale) return total;

    const originalItems = originalSale.items || [];

    const allProductTotal = originalItems.reduce(
      (sum, item) => sum + n(item.productTotal),
      0
    );

    let returnAdjustment = 0;

    for (const returnedItem of ret.items || []) {
      if (returnedItem.stockType !== "OWN") continue;

      const originalItem = originalItems.find(
        (item) =>
          String(item._id) ===
          String(returnedItem.originalSaleItemId)
      );

      if (!originalItem) continue;

      const originalWeight = n(originalItem.weightKg);

      const returnRatio =
        originalWeight > 0
          ? Math.min(
              1,
              n(returnedItem.weightKg) / originalWeight
            )
          : 0;

      // Original sale's allocated other cost + discount
      const allocatedOtherCost =
        allProductTotal > 0
          ? n(originalSale.otherCost) *
            (n(originalItem.productTotal) / allProductTotal) *
            returnRatio
          : 0;

      const allocatedDiscount =
        allProductTotal > 0
          ? n(originalSale.discount) *
            (n(originalItem.productTotal) / allProductTotal) *
            returnRatio
          : 0;

      returnAdjustment +=
        n(returnedItem.productTotal) -
        n(returnedItem.costTotal) +
        n(returnedItem.commissionTotal) -
        allocatedOtherCost -
        allocatedDiscount;
    }

    return total + returnAdjustment;
  },
  0
);
    const returnedCommission = returns.reduce((s, ret) => s + (ret.items || []).filter((x) => x.stockType === "COMMISSION").reduce((a, x) => a + n(x.commissionTotal), 0), 0);
    const totalExpense = expenses.reduce((s, x) => s + n(x.amount), 0);
    const netSales = grossSales - returnAmount;

const netProfitBeforeExpense =
  ownProfitBeforeReturns -
  returnProfitAdjustment +
  commissionIncome -
  returnedCommission +
  commissionLotProfit;

const netProfit = netProfitBeforeExpense - totalExpense;

    const isInSelectedRange = (value) => value && new Date(value) >= range.$gte && new Date(value) < range.$lt;
    const purchaseRows = purchases.filter((x) => isInSelectedRange(x.purchaseDate));
    const purchaseGross = purchaseRows.reduce((s, x) => s + n(x.totalPurchaseAmount), 0);
    const purchaseReturns = purchases.reduce((s, x) => s + (x.returnHistory || []).filter((ret) => isInSelectedRange(ret.returnDate)).reduce((a, ret) => a + n(ret.returnAmount), 0), 0);
    const purchaseNet = purchaseGross - purchaseReturns;

    const accountBalanceMap = new Map(accountBalances.map((x) => [String(x._id), x]));
    const accountRows = accounts.map((a) => {
      const ledger = accountBalanceMap.get(String(a._id));
      const balance = ledger?.count ? n(ledger.balance) : n(a.openingBalance);
      return { id: a._id, name: a.accountName, type: a.accountType, bankName: a.bankName || "", balance: r2(balance) };
    });
    const cashBalance = accountRows.filter((x) => x.type === "CASH").reduce((s, x) => s + x.balance, 0);
    const bankBalance = accountRows.filter((x) => x.type === "BANK").reduce((s, x) => s + x.balance, 0);
    const mobileBankBalance = accountRows.filter((x) => x.type === "BKASH").reduce((s, x) => s + x.balance, 0);

    const customerMap = new Map(customerLedgers.map((x) => [String(x._id), x]));
    const customerDues = customers.map((c) => {
      const ledger = customerMap.get(String(c._id)) || {};
      return { id: c._id, name: c.customerName, company: c.companyName || "", mobile: c.mobile || "", due: r2(n(c.openingBalance) + n(ledger.debit) - n(ledger.credit)) };
    }).filter((x) => x.due > 0.009).sort((a, b) => b.due - a.due);
    const supplierMap = new Map(supplierLedgers.map((x) => [String(x._id), x]));
    const supplierDues = suppliers.map((s) => {
      const ledger = supplierMap.get(String(s._id)) || {};
      return { id: s._id, name: s.supplierName, company: s.companyName || "", mobile: s.mobile || "", due: r2(n(s.openingBalance) + n(ledger.debit) - n(ledger.credit)) };
    }).filter((x) => x.due > 0.009).sort((a, b) => b.due - a.due);
    const stockValue = r2(stockLots.reduce((s, x) => s + n(x.remainingWeightKg) * n(x.purchasePricePerKg), 0));
    const loanMap = new Map();
    loanTransactions.forEach((t) => {
      const id = String(t.providerId);
      const old = loanMap.get(id) || 0;
      loanMap.set(id, old + (t.transactionType === "RECEIVED" ? n(t.principalAmount) : -n(t.principalAmount)));
    });
    const loanDues = loanProviders.map((p) => ({ id: p._id, name: p.providerName, due: r2(n(p.openingBalance) + (loanMap.get(String(p._id)) || 0)) })).filter((x) => x.due > 0.009).sort((a, b) => b.due - a.due);

    const searchResults = [];
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      const [foundSales, foundLots, foundExpenses, foundCustomers, foundSuppliers] = await Promise.all([
        Sale.find({ $or: [{ invoiceNumber: rx }, { customerName: rx }, { customerMobile: rx }], status: "COMPLETED" }).select("invoiceNumber customerName invoiceDate grandTotal").sort({ invoiceDate: -1 }).limit(12).lean(),
        Lot.find({ $or: [{ lotCode: rx }, { productName: rx }], lotType: "PURCHASE" }).select("lotCode productName purchaseDate totalPurchaseAmount").sort({ purchaseDate: -1 }).limit(12).lean(),
        Expense.find({ $or: [{ voucherNumber: rx }, { categoryName: rx }, { description: rx }, { accountName: rx }] }).select("voucherNumber categoryName description expenseDate amount").sort({ expenseDate: -1 }).limit(12).lean(),
        Customer.find({ $or: [{ customerName: rx }, { companyName: rx }, { mobile: rx }] }).select("customerName companyName mobile").limit(12).lean(),
        Supplier.find({ $or: [{ supplierName: rx }, { companyName: rx }, { mobile: rx }] }).select("supplierName companyName mobile").limit(12).lean(),
      ]);
      foundSales.forEach((x) => searchResults.push({ type: "SALE", title: x.invoiceNumber, subtitle: x.customerName, date: x.invoiceDate, amount: n(x.grandTotal) }));
      foundLots.forEach((x) => searchResults.push({ type: "PURCHASE", title: x.lotCode, subtitle: x.productName, date: x.purchaseDate, amount: n(x.totalPurchaseAmount) }));
      foundExpenses.forEach((x) => searchResults.push({ type: "EXPENSE", title: x.voucherNumber || x.categoryName, subtitle: x.description || x.categoryName, date: x.expenseDate, amount: n(x.amount) }));
      foundCustomers.forEach((x) => searchResults.push({ type: "CUSTOMER", title: x.customerName, subtitle: [x.companyName, x.mobile].filter(Boolean).join(" • "), date: null, amount: 0 }));
      foundSuppliers.forEach((x) => searchResults.push({ type: "SUPPLIER", title: x.supplierName, subtitle: [x.companyName, x.mobile].filter(Boolean).join(" • "), date: null, amount: 0 }));
    }

    return res.json({
      success: true,
      data: {
        period: { startDate, endDate },
        activity: {
          purchaseGross: r2(purchaseGross), purchaseReturns: r2(purchaseReturns), purchaseNet: r2(purchaseNet), purchaseCount: purchaseRows.length,
          grossSales: r2(grossSales), salesReturns: r2(returnAmount), netSales: r2(netSales), salesCount: sales.length,
          ownProfit: r2(ownProfitBeforeReturns - returnProfitAdjustment), commissionIncome: r2(commissionIncome - returnedCommission),
          expenses: r2(totalExpense), netProfit: r2(netProfit), netLoss: r2(Math.max(0, -netProfit)),
          commissionLotProfit: commissionLotProfit,
        },
        position: {
          cash: r2(cashBalance), bank: r2(bankBalance), mobileBanking: r2(mobileBankBalance), cashAndBank: r2(cashBalance + bankBalance + mobileBankBalance),
          customerReceivable: r2(customerDues.reduce((s, x) => s + x.due, 0)), supplierPayable: r2(supplierDues.reduce((s, x) => s + x.due, 0)),
          loanPayable: r2(loanDues.reduce((s, x) => s + x.due, 0)), stockValue, productCount,
          totalAssets: r2(cashBalance + bankBalance + mobileBankBalance + customerDues.reduce((s, x) => s + x.due, 0) + stockValue),
          totalLiabilities: r2(supplierDues.reduce((s, x) => s + x.due, 0) + loanDues.reduce((s, x) => s + x.due, 0)),
        },
        accounts: accountRows,
        customerDues: customerDues.slice(0, 15), supplierDues: supplierDues.slice(0, 15), loanDues: loanDues.slice(0, 10),
        recent: {
          sales: sales.slice(0, 8).map((x) => ({ type: "SALE", title: x.invoiceNumber, party: x.customerName, date: x.invoiceDate, amount: n(x.grandTotal) })),
          purchases: purchaseRows.slice(0, 8).map((x) => ({ type: "PURCHASE", title: x.lotCode, party: x.productName, date: x.purchaseDate, amount: n(x.totalPurchaseAmount) })),
          expenses: expenses.slice(0, 8).map((x) => ({ type: "EXPENSE", title: x.voucherNumber || x.categoryName, party: x.description || x.accountName, date: x.expenseDate, amount: n(x.amount) })),
        },
        searchResults,
      },
    });
  } catch (error) {
    console.error("BUSINESS OVERVIEW ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Business overview load failed" });
  }
});

export default router;
