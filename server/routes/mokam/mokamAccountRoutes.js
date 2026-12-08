
import express from "express";
import mongoose from "mongoose";

import MokamChalan from "../../models/mokam/MokamChalan.js";
import MokamAccountTransaction from "../../models/mokam/MokamAccountTransaction.js";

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
    const { categoryId, amount, paymentMethod, transactionDate, notes } = req.body;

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
      transactionDate: transactionDate || new Date(),
      amount: expenseAmount,
      paymentMethod,
      expenseCategory: category.categoryName,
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
// GET: Mokam Account Transaction History with Filters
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

    if (fromDate || toDate) {
      filter.transactionDate = {};

      if (fromDate) {
        const start = new Date(fromDate);
        if (Number.isNaN(start.getTime())) {
          return res.status(400).json({
            success: false,
            message: "From Date সঠিক নয়।",
          });
        }
        start.setHours(0, 0, 0, 0);
        filter.transactionDate.$gte = start;
      }

      if (toDate) {
        const end = new Date(toDate);
        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({
            success: false,
            message: "To Date সঠিক নয়।",
          });
        }
        end.setHours(23, 59, 59, 999);
        filter.transactionDate.$lte = end;
      }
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

    const transactions = await MokamAccountTransaction.find(filter)
      .populate("categoryId", "categoryName categoryType")
      .sort({ transactionDate: -1, createdAt: -1 })
      .lean();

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
