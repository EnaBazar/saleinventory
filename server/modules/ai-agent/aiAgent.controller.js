import mongoose from "mongoose";
import {
  processAgentMessage,
  consumePendingCustomerPayment,
} from "./aiAgent.service.js";
import { prepareCustomerData } from "./aiAgent.tools.js";
import Customer from "../../models/Customer.js";
import CustomerLedger from "../../models/CustomerLedger.js";
import Account from "../../models/Account.js";
import AccountLedger from "../../models/AccountLedger.js";

import ActivityLog from "../../models/ActivityLog.js";

export const getAgentStatus = async (req, res) => {
  res.status(200).json({
    success: true,
    agent: "SaleInventory AI Agent",
    status: "online",
    mode: "local-agent ",
    aiConnected: false,
    features: ["Customer Management", "Duplicate Detection"],
  });
};

export const chatWithAgent = async (req, res) => {
  try {
    const message = String(req.body.message || "");

    const isCustomerStatementRequest =
      /(হিসাব|স্টেটমেন্ট|লেনদেন|খতিয়ান|বিবরণ|statement|ledger|transaction)/i.test(message) &&
      /(কাস্টমার|customer|এর|র|হিসাব|লেনদেন)/i.test(message);

    const isCustomerReadRequest =
      (
        /(কাস্টমার|customer)/i.test(message) &&
        /(তালিকা|লিস্ট|দেখাও|দেখতে|list|show|বকেয়া|বাকি|পাওনা|due|outstanding)/i.test(message)
      ) ||
      /(কার কার টাকা বাকি|কার কাছে টাকা পাওনা|কাস্টমারদের বকেয়া)/i.test(message);

    const role = String(req.admin?.role || "").toUpperCase();
    const permissions = req.admin?.permissions?.customers;
    const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";

    if (isCustomerStatementRequest) {
      const allowed = isAdmin ||
        (permissions?.enabled === true &&
         permissions?.features?.statement === true);

      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: "কাস্টমারের বিস্তারিত হিসাব দেখার অনুমতি আপনার নেই।",
        });
      }
    } else if (isCustomerReadRequest) {
      const allowed = isAdmin ||
        (permissions?.enabled === true &&
         permissions?.features?.view === true);

      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: "কাস্টমারের তথ্য দেখার অনুমতি আপনার নেই।",
        });
      }
    }

     const result = await processAgentMessage(
      req.body.message,
      req.admin.adminId
    );

    return res.status(200).json({
      ...result,
      mode: "local-agent",
      aiConnected: false,
    });
  } catch (error) {
    console.error("AI Agent Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "AI Agent chat failed.",
    });
  }
};

export const confirmCustomerCreation = async (req, res) => {
  try {
    if (req.body.confirmed !== true) {
      return res.status(400).json({
        success: false,
        message: "Customer creation confirmation is required.",
      });
    }

    const result = prepareCustomerData(req.body.customer);

    if (!result.success) {
      return res.status(400).json(result);
    }

    const normalizedMobile = String(
      result.customer.mobile || ""
    ).replace(/\D/g, "");

    if (normalizedMobile) {
      const customers = await Customer.find({
        mobile: { $exists: true, $ne: "" },
      }).select("customerName mobile address").limit(500);

      const existingCustomer = customers.find(
        (customer) =>
          String(customer.mobile || "").replace(/\D/g, "") ===
          normalizedMobile
      );

      if (existingCustomer) {
        return res.status(409).json({
          success: false,
          duplicate: true,
          message: `এই মোবাইল নম্বরটি আগে থেকেই ${existingCustomer.customerName} নামের কাস্টমারের কাছে আছে।`,
          existingCustomer,
        });
      }
    }

    const customer = await Customer.create(result.customer);

    let activityLogWarning = false;

    try {
      await ActivityLog.create({
        adminId: req.admin.adminId,
        adminName: req.admin.name,
        adminUsername: req.admin.username,
        action: "CREATE",
        module: "CUSTOMER",
        description: `Customer created by AI Assistant: ${customer.customerName}`,
        targetId: customer._id,
        targetName: customer.customerName,
        metadata: {
          source: "AI_ASSISTANT",
          customerType: customer.customerType,
        },
      });
    } catch (logError) {
      activityLogWarning = true;
      console.error("Customer Activity Log Error:", logError);
    }

    return res.status(201).json({
      success: true,
      message: `Customer ${customer.customerName} created successfully.`,
      customer,
      activityLogWarning,
    });
  } catch (error) {
    console.error("AI Customer Creation Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Customer creation failed.",
    });
  }
};
export const confirmCustomerUpdate = async (req, res) => {
  try {
    if (req.body.confirmed !== true) {
      return res.status(400).json({
        success: false,
        message: "Customer update confirmation is required.",
      });
    }

    const { customerId, updates } = req.body;

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer update data.",
      });
    }

    const allowedFields = [
      "customerName",
      "companyName",
      "contactPerson",
      "mobile",
      "alternateMobile",
      "address",
      "customerType",
      "notes",
      "isActive",
    ];

    const updateData = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(updates, field)) {
        updateData[field] = updates[field];
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid customer fields provided.",
      });
    }

    if (
      updateData.customerName !== undefined &&
      !String(updateData.customerName).trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Customer name cannot be empty.",
      });
    }

    if (updateData.customerType !== undefined) {
      const validTypes = ["REGULAR", "WHOLESALE", "RETAIL"];

      if (!validTypes.includes(updateData.customerType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid customer type.",
        });
      }
    }

    if (updateData.isActive !== undefined &&
        typeof updateData.isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Invalid active status.",
      });
    }

    for (const field of [
      "customerName",
      "companyName",
      "contactPerson",
      "mobile",
      "alternateMobile",
      "address",
      "notes",
    ]) {
      if (updateData[field] !== undefined) {
        updateData[field] = String(updateData[field]).trim();
      }
    }

    const existingCustomer = await Customer.findById(customerId);

    if (!existingCustomer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    if (updateData.mobile) {
      const normalizedMobile = updateData.mobile.replace(/\D/g, "");

      if (normalizedMobile) {
        const customers = await Customer.find({
          _id: { $ne: customerId },
          mobile: { $exists: true, $ne: "" },
        }).select("customerName mobile").limit(500);

        const duplicateCustomer = customers.find(
          (customer) =>
            String(customer.mobile || "").replace(/\D/g, "") ===
            normalizedMobile
        );

        if (duplicateCustomer) {
          return res.status(409).json({
            success: false,
            duplicate: true,
            message: `এই মোবাইল নম্বরটি আগে থেকেই ${duplicateCustomer.customerName} নামের কাস্টমারের কাছে আছে।`,
          });
        }
      }
    }

    const changes = {};

    for (const [field, newValue] of Object.entries(updateData)) {
      const oldValue = existingCustomer[field];

      if (String(oldValue ?? "") !== String(newValue ?? "")) {
        changes[field] = {
          old: oldValue ?? "",
          new: newValue,
        };
      }
    }

    if (Object.keys(changes).length === 0) {
      return res.json({
        success: true,
        message: "কাস্টমারের তথ্যে কোনো পরিবর্তন প্রয়োজন নেই।",
        customer: existingCustomer,
      });
    }

    const customer = await Customer.findByIdAndUpdate(
      customerId,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    let activityLogWarning = false;

    try {
      await ActivityLog.create({
        adminId: req.admin.adminId,
        adminName: req.admin.name,
        adminUsername: req.admin.username,
        action: "UPDATE",
        module: "CUSTOMER",
        description: `Customer updated by AI Assistant: ${customer.customerName}`,
        targetId: customer._id,
        targetName: customer.customerName,
        metadata: {
          source: "AI_ASSISTANT",
          changes,
        },
      });
    } catch (logError) {
      activityLogWarning = true;
      console.error("Customer Update Activity Log Error:", logError);
    }

    return res.json({
      success: true,
      message: `Customer ${customer.customerName} updated successfully.`,
      customer,
      activityLogWarning,
    });
  } catch (error) {
    console.error("AI Customer Update Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Customer update failed.",
    });
  }
};


async function recalculateAICustomerLedgerBalances(customerId) {
  const customer = await Customer.findById(customerId);
  if (!customer) throw new Error("Customer not found.");

  const transactions = await CustomerLedger.find({
    customerId,
  }).sort({
    transactionDate: 1,
    createdAt: 1,
    _id: 1,
  });

  let balance = Number(customer.openingBalance || 0);
  const bulkOperations = [];

  for (const transaction of transactions) {
    if (transaction.isVoided === true) {
      bulkOperations.push({
        updateOne: {
          filter: { _id: transaction._id },
          update: {
            $set: {
              balanceAfter: Number(balance.toFixed(2)),
            },
          },
        },
      });
      continue;
    }

    balance +=
      Number(transaction.debit || 0) -
      Number(transaction.credit || 0);

    bulkOperations.push({
      updateOne: {
        filter: { _id: transaction._id },
        update: {
          $set: {
            balanceAfter: Number(balance.toFixed(2)),
          },
        },
      },
    });
  }

  if (bulkOperations.length > 0) {
    await CustomerLedger.bulkWrite(bulkOperations);
  }

  return Number(balance.toFixed(2));
}

export const confirmCustomerPayment = async (req, res) => {
  let payment = null;

  try {
    if (req.body.confirmed !== true) {
      return res.status(400).json({
        success: false,
        message: "Payment confirmation is required.",
      });
    }

    const { token } = req.body;

    if (!token || typeof token !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid payment confirmation token.",
      });
    }

    const pending = consumePendingCustomerPayment(
      token,
      req.admin.adminId
    );

    if (!pending) {
      return res.status(400).json({
        success: false,
        message: "Payment preview expired, invalid, or already used. Please prepare a new payment.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(pending.customerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer.",
      });
    }

    const customer = await Customer.findOne({
      _id: pending.customerId,
      isActive: true,
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Active customer not found.",
      });
    }

    const amount = Number(pending.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment amount.",
      });
    }

    const validMethods = [
      "CASH",
      "BANK",
      "BKASH",
      "NAGAD",
      "ROCKET",
      "OTHER",
    ];

    if (!validMethods.includes(pending.paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
    }

    const accountRequiredMethods = ["CASH", "BANK", "BKASH"];
    let selectedAccount = null;

    if (accountRequiredMethods.includes(pending.paymentMethod)) {
      if (!pending.accountId ||
          !mongoose.Types.ObjectId.isValid(pending.accountId)) {
        return res.status(400).json({
          success: false,
          message: "A valid account is required for this payment.",
        });
      }

      selectedAccount = await Account.findOne({
        _id: pending.accountId,
        isActive: true,
        accountType: pending.paymentMethod,
      });

      if (!selectedAccount) {
        return res.status(400).json({
          success: false,
          message: "Selected account is no longer active or does not match the payment method.",
        });
      }
    }

    payment = await CustomerLedger.create({
      customerId: customer._id,
      type: "PAYMENT",
        aiRequestId: pending.aiRequestId,
      amount,
      debit: 0,
      credit: amount,
      paymentMethod: pending.paymentMethod,
      transactionId: "",
      reference: "",
      description: "Customer payment received by AI Assistant",
      transactionDate: new Date(),
createdBy: {
  adminId: req.admin.adminId,
  name: req.admin.name,
  username: req.admin.username,
},
    });

    let accountLedger = null;

    try {
      if (selectedAccount) {
        accountLedger = await AccountLedger.create({
          accountId: selectedAccount._id,
          customerPaymentId: payment._id,
          source: "CUSTOMER_PAYMENT",
          transactionType: "DEPOSIT",
          direction: "IN",
          amount,
          reference: "",
          transactionId: "",
          description: `Customer Collection - ${customer.customerName}`,
          transactionDate: payment.transactionDate,
          createdBy: {
            adminId: req.admin.adminId,
            adminName: req.admin.name,
            adminUsername: req.admin.username,
          },
        });
      }
    } catch (accountError) {
      await CustomerLedger.deleteOne({ _id: payment._id });
      payment = null;
      throw accountError;
    }

    const closingBalance =
      await recalculateAICustomerLedgerBalances(customer._id);

    let activityLogWarning = false;

    try {
      await ActivityLog.create({
        adminId: req.admin.adminId,
        adminName: req.admin.name,
        adminUsername: req.admin.username,
        action: "CREATE",
        module: "CUSTOMER",
        description: `Customer payment received by AI Assistant: ${customer.customerName} - ${amount} BDT`,
        targetId: customer._id,
        targetName: customer.customerName,
        metadata: {
          source: "AI_ASSISTANT",
          paymentId: payment._id,
          accountLedgerId: accountLedger?._id || null,
          amount,
          paymentMethod: pending.paymentMethod,
          accountName: selectedAccount?.accountName || null,
        },
      });
    } catch (logError) {
      activityLogWarning = true;
      console.error("AI Customer Payment Activity Log Error:", logError);
    }

    return res.status(201).json({
      success: true,
      message: `${customer.customerName} থেকে ${amount.toLocaleString("en-US")} টাকা জমা সফল হয়েছে।`,
      payment,
      accountLedger,
      closingBalance,
      activityLogWarning,
    });
   } catch (error) {
    console.error("AI Customer Payment Error:", error);

    if (error.code === 11000 && error.keyPattern?.aiRequestId) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        message: "এই পেমেন্টটি ইতিমধ্যে সংরক্ষণ করা হয়েছে। দ্বিতীয়বার টাকা জমা হয়নি।",
      });
    }

    return res.status(500).json({
      success: false,
      message: error.message || "Customer payment failed.",
    });
  }
};
