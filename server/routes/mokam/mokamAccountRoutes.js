
import express from "express";
import mongoose from "mongoose";

import MokamChalan from "../../models/mokam/MokamChalan.js";
import MokamAccountTransaction from "../../models/mokam/MokamAccountTransaction.js";
import MokamPurchase from "../../models/mokam/MokamPurchase.js";


const router = express.Router();

const getAdminId = (req) => req.admin?.adminId;

const toNumber = (value) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

const generateTransactionNumber = () => {
  return `MA-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
};

// GET: Completed Challans with payment and due information
router.get("/challans", async (req, res) => {
  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    const challans = await MokamChalan.find({
      adminId,
      status: "COMPLETED",
    })
      .sort({ chalanDate: -1 })
      .lean();

    const challanIds = challans.map((item) => item._id);

    const payments = await MokamAccountTransaction.find({
      adminId,
      transactionType: "CHALLAN_PAYMENT",
      challanId: { $in: challanIds },
      isVoided: false,
    }).lean();

    const paymentMap = {};

    payments.forEach((payment) => {
      const id = String(payment.challanId);
      paymentMap[id] = (paymentMap[id] || 0) + toNumber(payment.amount);
    });

    const result = challans.map((challan) => {
      const previousCash = toNumber(challan.previousCash);
      const newPayments = paymentMap[String(challan._id)] || 0;
      const totalExpense = toNumber(challan.totalOtherCost);
      const totalPaid = previousCash + newPayments;

      return {
        ...challan,
        totalExpense,
        previousCash,
        newPayments,
        totalPaid,
        dueAmount: Math.max(0, totalExpense - totalPaid),
      };
    });

    return res.json({
      success: true,
      challans: result,
    });
  } catch (error) {
    console.error("Mokam challan payment list error:", error);

    return res.status(500).json({
      success: false,
      message: "Challan payment list আনতে সমস্যা হয়েছে।",
    });
  }
});

// POST: Pay Challan from Mokam Accounts only
router.post("/challans/:challanId/pay", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { challanId } = req.params;
    const { amount, paymentMethod, transactionDate, notes } = req.body;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(challanId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Challan ID.",
      });
    }

    const payAmount = toNumber(amount);

    if (payAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment amount সঠিক নয়।",
      });
    }

    const allowedMethods = ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET"];

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Payment method সঠিক নয়।",
      });
    }

    const challan = await MokamChalan.findOne({
      _id: challanId,
      adminId,
      status: "COMPLETED",
    });

    if (!challan) {
      return res.status(404).json({
        success: false,
        message: "Challan পাওয়া যায়নি।",
      });
    }

    const previousPayments = await MokamAccountTransaction.find({
      adminId,
      challanId,
      transactionType: "CHALLAN_PAYMENT",
      isVoided: false,
    }).lean();

    const newPaymentsTotal = previousPayments.reduce(
      (sum, item) => sum + toNumber(item.amount),
      0
    );

    const totalExpense = toNumber(challan.totalOtherCost);
    const previousCash = toNumber(challan.previousCash);
    const dueAmount = Math.max(
      0,
      totalExpense - previousCash - newPaymentsTotal
    );

    if (payAmount > dueAmount) {
      return res.status(400).json({
        success: false,
        message: `Payment Due-এর বেশি হতে পারবে না। বর্তমান Due: ${dueAmount}`,
        dueAmount,
      });
    }

   const payment = await MokamAccountTransaction.create({
  adminId,

  masterInvoiceId: challan.masterInvoiceId || null,
  masterInvoiceNumber: challan.masterInvoiceNumber || "",

  transactionNumber: generateTransactionNumber(),
  transactionType: "CHALLAN_PAYMENT",
  transactionDate: transactionDate || new Date(),
  amount: payAmount,
  paymentMethod,
  challanId: challan._id,
  challanNumber: challan.chalanNumber,
  description: `Challan Payment - ${challan.chalanNumber}`,
  notes: notes || "",
  createdBy: {
    adminId,
    adminName: req.admin?.adminName || "",
    adminUsername: req.admin?.adminUsername || "",
  },
});

    return res.status(201).json({
      success: true,
      message: "Challan Payment সফলভাবে সংরক্ষণ হয়েছে।",
      payment,
      dueAmountAfterPayment: dueAmount - payAmount,
    });
  } catch (error) {
    console.error("Mokam challan payment error:", error);

    return res.status(500).json({
      success: false,
      message: "Challan Payment সংরক্ষণ করা যায়নি।",
    });
  }
});


// POST: Receive Money into Mokam Accounts
router.post("/money-received", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const {
      categoryId,
      amount,
      paymentMethod,
      transactionDate,
      notes,
    } = req.body;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(categoryId)) {
      return res.status(400).json({
        success: false,
        message: "সঠিক Deposit Category নির্বাচন করুন।",
      });
    }

    const category = await mongoose.model("MokamAccountCategory").findOne({
      _id: categoryId,
      adminId,
      categoryType: "DEPOSIT",
      isActive: true,
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Deposit Category পাওয়া যায়নি।",
      });
    }

    const receiveAmount = toNumber(amount);

    if (receiveAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "সঠিক Amount দিন।",
      });
    }

    const allowedMethods = ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET"];

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Payment Method সঠিক নয়।",
      });
    }

    const transaction = await MokamAccountTransaction.create({
      adminId,
      transactionNumber: generateTransactionNumber(),
      transactionType: "MONEY_RECEIVED",
      sourceType: category.categoryName === "মহাজন" ? "LOAN" : "OTHER_INCOME",
      categoryId: category._id,
      transactionDate: transactionDate || new Date(),
      amount: receiveAmount,
      paymentMethod,
      description: category.categoryName,
      notes: notes || "",
      createdBy: {
        adminId,
        adminName: req.admin?.adminName || "",
        adminUsername: req.admin?.adminUsername || "",
      },
    });

    return res.status(201).json({
      success: true,
      message: "টাকা সফলভাবে জমা হয়েছে।",
      transaction,
    });
  } catch (error) {
    console.error("Mokam money received error:", error);

    return res.status(500).json({
      success: false,
      message: "টাকা জমা সংরক্ষণ করা যায়নি।",
    });
  }
});


// POST: Save Mokam Other Expense
router.post("/other-expenses", async (req, res) => {
  try {
    const adminId = getAdminId(req);

    const {
      categoryId,
      masterInvoiceId,
      amount,
      paymentMethod,
      transactionDate,
      notes,
    } = req.body;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(categoryId)) {
      return res.status(400).json({
        success: false,
        message: "Expense Category নির্বাচন করুন।",
      });
    }

    const category = await mongoose.model("MokamAccountCategory").findOne({
      _id: categoryId,
      adminId,
      categoryType: "EXPENSE",
      isActive: true,
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Expense Category পাওয়া যায়নি।",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(masterInvoiceId)) {
      return res.status(400).json({
        success: false,
        message: "Master Invoice নির্বাচন করুন।",
      });
    }

    const masterInvoice = await mongoose.model("MokamMasterInvoice").findOne({
      _id: masterInvoiceId,
      adminId,
      status: { $ne: "CANCELLED" },
    });

    if (!masterInvoice) {
      return res.status(404).json({
        success: false,
        message: "Master Invoice পাওয়া যায়নি।",
      });
    }

    const expenseAmount = toNumber(amount);

    if (expenseAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "সঠিক Amount দিন।",
      });
    }

    const allowedMethods = ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET"];

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Payment Method সঠিক নয়।",
      });
    }

    const transaction = await MokamAccountTransaction.create({
      adminId,
      transactionNumber: generateTransactionNumber(),
      transactionType: "OTHER_EXPENSE",

      categoryId: category._id,

      masterInvoiceId: masterInvoice._id,
      masterInvoiceNumber: masterInvoice.invoiceNumber,

      transactionDate: transactionDate || new Date(),
      amount: expenseAmount,
      paymentMethod,

      partyName: masterInvoice.supplierName || "",
      expenseCategory: category.categoryName,
      description: `${category.categoryName} - ${masterInvoice.invoiceNumber}`,
      notes: notes || "",

      createdBy: {
        adminId,
        adminName: req.admin?.adminName || "",
        adminUsername: req.admin?.adminUsername || "",
      },
    });

    return res.status(201).json({
      success: true,
      message: "খরচ সফলভাবে সংরক্ষণ হয়েছে।",
      transaction,
    });
  } catch (error) {
    console.error("Mokam other expense error:", error);

    return res.status(500).json({
      success: false,
      message: "খরচ সংরক্ষণ করা যায়নি।",
    });
  }
});


// GET: Mokam Account Transaction History
router.get("/transactions", async (req, res) => {
  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    const {
      type,
      paymentMethod,
      fromDate,
      toDate,
      search,
      purchaseId,
      challanId,
      partyName,
      masterInvoiceId,
    } = req.query;

    const allowedTypes = [
      "MONEY_RECEIVED",
      "CHALLAN_EXPENSE",
      "CHALLAN_PAYMENT",
      "PURCHASE_PAYMENT",
      "OTHER_EXPENSE",
      "LOAN_REPAYMENT",
    ];

    const filter = {
      adminId,
      isVoided: false,
    };

    if (type && type !== "ALL") {
      if (!allowedTypes.includes(type)) {
        return res.status(400).json({
          success: false,
          message: "Transaction Type সঠিক নয়।",
        });
      }

      filter.transactionType = type;
    } else {
      filter.transactionType = { $in: allowedTypes };
    }

    if (paymentMethod && paymentMethod !== "ALL") {
      filter.paymentMethod = paymentMethod;
    }

    let startDate = null;
    let endDate = null;

    if (fromDate) {
      startDate = new Date(fromDate);

      if (Number.isNaN(startDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "From Date সঠিক নয়।",
        });
      }

      startDate.setHours(0, 0, 0, 0);
      filter.transactionDate = {
        ...(filter.transactionDate || {}),
        $gte: startDate,
      };
    }

    if (toDate) {
      endDate = new Date(toDate);

      if (Number.isNaN(endDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "To Date সঠিক নয়।",
        });
      }

      endDate.setHours(23, 59, 59, 999);
      filter.transactionDate = {
        ...(filter.transactionDate || {}),
        $lte: endDate,
      };
    }

    if (purchaseId) {
      if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
        return res.status(400).json({
          success: false,
          message: "Purchase ID সঠিক নয়।",
        });
      }

      filter.purchaseId = purchaseId;
    }

    if (challanId) {
      if (!mongoose.Types.ObjectId.isValid(challanId)) {
        return res.status(400).json({
          success: false,
          message: "Challan ID সঠিক নয়।",
        });
      }

      filter.challanId = challanId;
    }

    if (masterInvoiceId) {
      if (!mongoose.Types.ObjectId.isValid(masterInvoiceId)) {
        return res.status(400).json({
          success: false,
          message: "Master Invoice ID সঠিক নয়।",
        });
      }

      filter.masterInvoiceId = masterInvoiceId;
    }

    if (partyName) {
      filter.partyName = {
        $regex: partyName,
        $options: "i",
      };
    }

    if (search?.trim()) {
      const searchRegex = {
        $regex: search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };

      filter.$or = [
        { transactionNumber: searchRegex },
        { partyName: searchRegex },
        { purchaseNumber: searchRegex },
        { purchaseProductName: searchRegex },
        { challanNumber: searchRegex },
        { expenseCategory: searchRegex },
        { description: searchRegex },
        { notes: searchRegex },
      ];
    }

    // আগের Account Transactions
    const accountTransactions = await MokamAccountTransaction.find(filter)
      .populate("categoryId", "categoryName categoryType")
      .sort({ transactionDate: -1, createdAt: -1 })
      .lean();

// Challan Cost-এর বিস্তারিত তথ্য Master Invoice History-তে যুক্ত করা

// Challan Cost Details - Match by Challan ID and Master Invoice ID
const challanExpenseTransactions = accountTransactions.filter(
  (item) => item.transactionType === "CHALLAN_EXPENSE"
);

const challanIds = [
  ...new Set(
    challanExpenseTransactions
      .map((item) => item.challanId)
      .filter(Boolean)
      .map((id) => String(id))
  ),
];

const masterInvoiceIds = [
  ...new Set(
    challanExpenseTransactions
      .map((item) => item.masterInvoiceId)
      .filter(Boolean)
      .map((id) => String(id))
  ),
];

const challanConditions = [];

if (challanIds.length > 0) {
  challanConditions.push({ _id: { $in: challanIds } });
}

if (masterInvoiceIds.length > 0) {
  challanConditions.push({
    masterInvoiceId: { $in: masterInvoiceIds },
  });
}

let challanMap = new Map();

if (challanConditions.length > 0) {
  const challans = await MokamChalan.find({
    adminId,
    $or: challanConditions,
  }).lean();

  challanMap = new Map();

  challans.forEach((challan) => {
    challanMap.set(String(challan._id), challan);
  });

  const challansByInvoice = new Map();

  challans.forEach((challan) => {
    const invoiceId = String(challan.masterInvoiceId || "");

    if (!invoiceId) return;

    if (!challansByInvoice.has(invoiceId)) {
      challansByInvoice.set(invoiceId, []);
    }

    challansByInvoice.get(invoiceId).push(challan);
  });

  accountTransactions.forEach((transaction) => {
    if (transaction.transactionType !== "CHALLAN_EXPENSE") return;

    let challan = transaction.challanId
      ? challanMap.get(String(transaction.challanId))
      : null;

    if (!challan && transaction.masterInvoiceId) {
      const invoiceChallans = challansByInvoice.get(
        String(transaction.masterInvoiceId)
      );

      if (invoiceChallans?.length === 1) {
        challan = invoiceChallans[0];
      }
    }

    const costDetails = [];

    const addCost = (title, amount) => {
      const value = toNumber(amount);

      if (value > 0) {
        costDetails.push({ title, amount: value });
      }
    };

    if (challan) {
      addCost("Transport Cost", challan.transportCost);
      addCost("Commission Cost", challan.commission);
      addCost("Labour Cost", challan.labour);

      (challan.otherCosts || []).forEach((cost) => {
        addCost(cost.description || "Other Cost", cost.amount);
      });
    }

    transaction.costDetails = costDetails;
  });
}


    let purchaseCostTransactions = [];

    // Purchase-এর Other Costs শুধু ALL অথবা OTHER_EXPENSE Filter-এ আসবে
    if (!type || type === "ALL" || type === "OTHER_EXPENSE") {
      const purchaseFilter = {
        adminId,
        otherCosts: { $exists: true, $ne: [] },
      };

      if (startDate || endDate) {
        purchaseFilter.purchaseDate = {};

        if (startDate) {
          purchaseFilter.purchaseDate.$gte = startDate;
        }

        if (endDate) {
          purchaseFilter.purchaseDate.$lte = endDate;
        }
      }

      if (masterInvoiceId) {
        purchaseFilter.masterInvoiceId = masterInvoiceId;
      }

      if (partyName) {
        purchaseFilter.$or = [
          { mokamName: { $regex: partyName, $options: "i" } },
          { supplierName: { $regex: partyName, $options: "i" } },
        ];
      }

      const purchases = await MokamPurchase.find(purchaseFilter)
        .populate("masterInvoiceId", "invoiceNumber supplierName")
        .sort({ purchaseDate: -1 })
        .lean();

      const searchValue = String(search || "").trim().toLowerCase();

      purchases.forEach((purchase) => {
        const invoice = purchase.masterInvoiceId || {};

        (purchase.otherCosts || []).forEach((cost, index) => {
          const amount = Number(cost.amount || 0);

          if (!Number.isFinite(amount) || amount <= 0) {
            return;
          }

          const costDate =
            cost.transactionDate ||
            cost.date ||
            purchase.purchaseDate;

          const transactionDate = new Date(costDate);

          if (Number.isNaN(transactionDate.getTime())) {
            return;
          }

          if (startDate && transactionDate < startDate) {
            return;
          }

          if (endDate && transactionDate > endDate) {
            return;
          }

          const costPaymentMethod =
            cost.paymentMethod || cost.method || "";

          if (
            paymentMethod &&
            paymentMethod !== "ALL" &&
            costPaymentMethod !== paymentMethod
          ) {
            return;
          }

          const description = String(
            cost.description ||
            cost.expenseCategory ||
            cost.category ||
            cost.costName ||
            cost.name ||
            cost.title ||
            "অন্যান্য খরচ"
          );

          const notes = String(cost.notes || cost.note || "");

          const invoiceNumber = invoice.invoiceNumber || "";

          const supplier = purchase.supplierName || purchase.mokamName || "";

          if (searchValue) {
            const searchable = [
              invoiceNumber,
              purchase.lotNo,
              supplier,
              purchase.mokamName,
              description,
              notes,
            ]
              .join(" ")
              .toLowerCase();

            if (!searchable.includes(searchValue)) {
              return;
            }
          }

          purchaseCostTransactions.push({
            _id: `${purchase._id}_COST_${index}`,

            transactionNumber: `${purchase.lotNo || "PURCHASE"}-COST-${index + 1}`,

            transactionType: "OTHER_EXPENSE",
            transactionDate,
            amount,

            paymentMethod: costPaymentMethod,

            partyName: supplier,

            purchaseId: purchase._id,
            purchaseNumber: invoiceNumber || purchase.lotNo || "",
            purchaseProductName: purchase.lotNo
              ? `Lot: ${purchase.lotNo}`
              : "",

            masterInvoiceId: invoice._id || null,
            masterInvoiceNumber: invoiceNumber,

            referenceId: invoice._id
              ? String(invoice._id)
              : `PURCHASE_${purchase._id}`,

            invoiceNumber,

            expenseCategory: description,
            description,
            notes,

            categoryId: null,
            isPurchaseOtherCost: true,
          });
        });
      });
    }

    // পুরোনো Transaction + Purchase Other Costs একসঙ্গে
    const transactions = [
      ...accountTransactions,
      ...purchaseCostTransactions,
    ].sort(
      (a, b) =>
        new Date(b.transactionDate).getTime() -
        new Date(a.transactionDate).getTime()
    );

    return res.json({
      success: true,
      total: transactions.length,
      transactions,
    });
  } catch (error) {
    console.error("Mokam transaction history error:", error);

    return res.status(500).json({
      success: false,
      message: "Transaction History লোড করা যায়নি।",
    });
  }
});

export default router;
