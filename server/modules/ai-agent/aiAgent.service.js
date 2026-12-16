
import { prepareCustomerData } from "./aiAgent.tools.js";
import {
  getCustomerList,
  getCustomerStatement,
} from "./aiAgent.customer.tools.js";
import Customer from "../../models/Customer.js";
import Account from "../../models/Account.js";
import { randomUUID } from "node:crypto";





const customerSessions = new Map();
const pendingCustomerPayments = new Map();
const pendingCustomerPaymentSelections = new Map();
export function consumePendingCustomerPayment(token, adminId) {
  const pending = pendingCustomerPayments.get(token);

  if (!pending) return null;

  if (pending.adminId !== String(adminId)) return null;

  if (Date.now() > pending.expiresAt) {
    pendingCustomerPayments.delete(token);
    return null;
  }

  pendingCustomerPayments.delete(token);

  return pending;
}
const fields = [
  {
    key: "customerName",
    label: "কাস্টমারের নাম",
    question: "কাস্টমারের নামটি বলুন।",
  },
  {
    key: "mobile",
    label: "মোবাইল নম্বর",
    question: "কাস্টমারের মোবাইল নম্বরটি বলুন। না থাকলে Skip বলুন।",
  },
  {
    key: "contactPerson",
    label: "Contact Person",
    question: "Contact Person-এর নাম বলুন। না থাকলে Skip বলুন।",
  },
  {
    key: "address",
    label: "ঠিকানা",
    question: "কাস্টমারের ঠিকানা বলুন। না থাকলে Skip বলুন।",
  },
  {
    key: "customerType",
    label: "কাস্টমারের ধরন",
    question: "কাস্টমারের ধরন বলুন: Regular, Wholesale, নাকি Retail?",
  },
  {
    key: "openingBalance",
    label: "Opening Balance",
    question: "Opening Balance কত? না থাকলে 0 বলুন।",
  },
];

const normalizeText = (value) =>
  String(value || "").trim().replace(/\s+/g, " ").toLowerCase();

const normalizeMobile = (value) =>
  String(value || "").replace(/\D/g, "");

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function findDuplicate(field, value) {
  const cleanValue = String(value || "").trim();

  if (!cleanValue) return null;

  if (field === "mobile") {
    const mobile = normalizeMobile(cleanValue);
    if (!mobile) return null;

    const customers = await Customer.find({
      mobile: { $exists: true, $ne: "" },
    })
      .select("customerName mobile address")
      .limit(500);

    return customers.find(
      (customer) => normalizeMobile(customer.mobile) === mobile
    ) || null;
  }

  const dbField =
    field === "customerName" ? "customerName" : "address";

  return Customer.findOne({
    [dbField]: {
      $regex: `^${escapeRegex(cleanValue)}$`,
      $options: "i",
    },
  }).select("customerName mobile address");
}

function parseCustomerUpdateCommand(text) {
  const patterns = [
    {
      field: "mobile",
      regex: /^(.+?)\s*(?:এর|র)?\s*মোবাইল(?:\s*নম্বর)?\s*(?:পরিবর্তন|বদল)\s*করে\s*(.+)$/i,
    },
    {
      field: "alternateMobile",
      regex: /^(.+?)\s*(?:এর|র)?\s*বিকল্প\s*মোবাইল(?:\s*নম্বর)?\s*(?:পরিবর্তন|বদল)\s*করে\s*(.+)$/i,
    },
    {
      field: "address",
      regex: /^(.+?)\s*(?:এর|র)?\s*ঠিকানা\s*(?:পরিবর্তন|বদল)\s*করে\s*(.+)$/i,
    },
    {
      field: "customerName",
      regex: /^(.+?)\s*(?:এর|র)?\s*নাম\s*(?:পরিবর্তন|বদল)\s*করে\s*(.+)$/i,
    },
  ];

  for (const pattern of patterns) {
    const match = String(text || "").trim().match(pattern.regex);

    if (match) {
      const customerName = match[1]
        .trim()
    .replace(/(?:এর|র|ে)$/, "")
        .trim();

      const value = match[2]
  .trim()
  .replace(/\s+(করো|করুন|দাও|দিন)$/i, "")
  .trim();
      if (!customerName || !value) return null;

      return {
        customerName,
        updates: {
          [pattern.field]: value,
        },
      };
    }
  }

  return null;
}
function normalizePaymentDigits(value) {
  const banglaDigits = "০১২৩৪৫৬৭৮৯";
  const englishDigits = "0123456789";

  return String(value || "").replace(/[০-৯]/g, (digit) => {
    return englishDigits[banglaDigits.indexOf(digit)];
  });
}

function parseCustomerPaymentCommand(message) {
  const text = normalizePaymentDigits(message).trim();

  const paymentIntent =
    /(জমা\s*নাও|জমা\s*করো|পেমেন্ট\s*নাও|টাকা\s*জমা|payment|collect)/i.test(text);

  if (!paymentIntent) return null;

  const amountMatch = text.match(/(\d[\d,]*)\s*(টাকা|tk|taka)?/i);

  const amount = amountMatch
    ? Number(amountMatch[1].replace(/,/g, ""))
    : 0;

  let paymentMethod = null;

  const methods = [
    { regex: /ক্যাশ|cash/i, value: "CASH" },
    { regex: /ব্যাংক|bank/i, value: "BANK" },
    { regex: /বিকাশ|bkash|bKash/i, value: "BKASH" },
    { regex: /নগদ|nagad/i, value: "NAGAD" },
    { regex: /রকেট|rocket/i, value: "ROCKET" },
    { regex: /অন্যান্য|other/i, value: "OTHER" },
  ];

  for (const method of methods) {
    if (method.regex.test(text)) {
      paymentMethod = method.value;
      break;
    }
  }

  let customerName = text
    .replace(/(\d[\d,]*)\s*(টাকা|tk|taka)?/i, " ")
    .replace(
      /জমা\s*নাও|জমা\s*করো|পেমেন্ট\s*নাও|টাকা\s*জমা|payment|collect/gi,
      " "
    )
    .replace(/ক্যাশ|cash|ব্যাংক|bank|বিকাশ|bkash|নগদ|nagad|রকেট|rocket|অন্যান্য|other/gi, " ")
    .replace(/থেকে|এর\s*কাছ\s*থেকে/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    amount,
    paymentMethod,
    customerName,
  };
}
async function prepareCustomerPaymentPreview({
  customer,
  amount,
  paymentMethod,
  adminId,
  selectedAccountId = null,
}) {
  const accountRequiredMethods = ["CASH", "BANK", "BKASH"];

  let accounts = [];

  if (accountRequiredMethods.includes(paymentMethod)) {
    accounts = await Account.find({
      accountType: paymentMethod,
      isActive: true,
    }).select("accountName accountType");

    if (accounts.length === 0) {
      return {
        success: true,
        action: "CUSTOMER_PAYMENT_ACCOUNT_MISSING",
        reply: `${paymentMethod} পদ্ধতির কোনো Active Account পাওয়া যায়নি। আগে Accounts মডিউলে অ্যাকাউন্ট তৈরি করুন।`,
      };
    }

  if (accounts.length > 1 && !selectedAccountId) {
  pendingCustomerPaymentSelections.set(String(adminId), {
    customerId: String(customer._id),
    customerName: customer.customerName,
    amount,
    paymentMethod,
    accounts: accounts.map((account) => ({
      accountId: String(account._id),
      accountName: account.accountName,
    })),
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return {
    success: true,
    action: "CUSTOMER_PAYMENT_ACCOUNT_SELECTION",
    data: {
      customerName: customer.customerName,
      amount,
      paymentMethod,
      accounts: accounts.map((account, index) => ({
        number: index + 1,
        accountId: String(account._id),
        accountName: account.accountName,
      })),
    },
    reply:
      `কোন অ্যাকাউন্টে টাকা জমা হবে?\n` +
      accounts.map((account, index) =>
        `${index + 1}. ${account.accountName}`
      ).join("\n") +
      `\n\nঅ্যাকাউন্টের নম্বর অথবা নাম বলুন।`,
  };
}
  }

  const account = selectedAccountId
  ? accounts.find(
      (item) => String(item._id) === String(selectedAccountId)
    )
  : accounts[0] || null;

if (selectedAccountId && !account) {
  return {
    success: true,
    action: "CUSTOMER_PAYMENT_INFO",
    reply: "নির্বাচিত অ্যাকাউন্টটি পাওয়া যায়নি। আবার অ্যাকাউন্ট নির্বাচন করুন।",
  };
}
  const token = randomUUID();
pendingCustomerPayments.set(token, {
  aiRequestId: token,
  adminId: String(adminId),
    customerId: String(customer._id),
    customerName: customer.customerName,
    amount,
    paymentMethod,
    accountId: account ? String(account._id) : null,
    accountName: account?.accountName || null,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return {
    success: true,
    action: "CUSTOMER_PAYMENT_PREVIEW",
    needsConfirmation: true,
    data: {
      token,
      customerId: String(customer._id),
      customerName: customer.customerName,
      amount,
      paymentMethod,
      accountId: account ? String(account._id) : null,
      accountName: account?.accountName || null,
    },
    reply:
      `পেমেন্ট সংরক্ষণের আগে যাচাই করুন:\n` +
      `কাস্টমার: ${customer.customerName}\n` +
      `পরিমাণ: ${amount.toLocaleString("en-US")} টাকা\n` +
      `পদ্ধতি: ${paymentMethod}\n` +
      `অ্যাকাউন্ট: ${account?.accountName || "প্রযোজ্য নয়"}\n\n` +
      `সংরক্ষণ করতে Confirm করুন।`,
  };
}
export async function processAgentMessage(message, adminId) {
  const text = String(message || "").trim();

// Customer Payment Account Selection
const pendingSelection = pendingCustomerPaymentSelections.get(
  String(adminId)
);

if (pendingSelection) {
  if (Date.now() > pendingSelection.expiresAt) {
    pendingCustomerPaymentSelections.delete(String(adminId));
  } else {
    const selectionText = normalizePaymentDigits(text).trim();

    const selectedNumber = selectionText.match(/^\d+$/);

    let selectedAccount = null;

    if (selectedNumber) {
      selectedAccount =
        pendingSelection.accounts[Number(selectedNumber[0]) - 1] || null;
    } else {
      selectedAccount = pendingSelection.accounts.find(
        (account) =>
          account.accountName.toLowerCase() === selectionText.toLowerCase()
      );
    }

    if (!selectedAccount) {
      return {
        success: true,
        action: "CUSTOMER_PAYMENT_ACCOUNT_SELECTION",
        reply: "সঠিক অ্যাকাউন্ট নম্বর অথবা সম্পূর্ণ অ্যাকাউন্টের নাম বলুন।",
      };
    }

    pendingCustomerPaymentSelections.delete(String(adminId));

    const customer = await Customer.findOne({
      _id: pendingSelection.customerId,
      isActive: true,
    });

    if (!customer) {
      return {
        success: true,
        action: "CUSTOMER_NOT_FOUND",
        reply: "কাস্টমারটি আর Active নেই। নতুন করে চেষ্টা করুন।",
      };
    }

    return prepareCustomerPaymentPreview({
      customer,
      amount: pendingSelection.amount,
      paymentMethod: pendingSelection.paymentMethod,
      adminId,
      selectedAccountId: selectedAccount.accountId,
    });
  }
}

  if (!text) {
    return {
      success: false,
      reply: "আপনি কী কাজ করতে চান বলুন।",
    };
  }

  // Customer Payment Intent
  const paymentCommand = parseCustomerPaymentCommand(text);

  if (paymentCommand) {
    const { amount, paymentMethod, customerName } = paymentCommand;

    if (!amount || amount <= 0) {
      return {
        success: true,
        action: "CUSTOMER_PAYMENT_INFO",
        reply: "কত টাকা জমা নেব তা বলুন।",
      };
    }

    if (!customerName) {
      return {
        success: true,
        action: "CUSTOMER_PAYMENT_INFO",
        reply: "কোন কাস্টমারের কাছ থেকে টাকা জমা নেব?",
      };
    }

    if (!paymentMethod) {
      return {
        success: true,
        action: "CUSTOMER_PAYMENT_INFO",
        reply: "পেমেন্ট পদ্ধতি বলুন: Cash, Bank, bKash, Nagad অথবা Rocket।",
      };
    }

    const matches = await Customer.find({
      customerName: {
        $regex: `^${escapeRegex(customerName)}$`,
        $options: "i",
      },
      isActive: true,
    }).select("customerName mobile openingBalance");

    if (matches.length === 0) {
      return {
        success: true,
        action: "CUSTOMER_NOT_FOUND",
        reply: `সক্রিয় কাস্টমার পাওয়া যায়নি: ${customerName}`,
      };
    }

    if (matches.length > 1) {
      return {
        success: true,
        action: "CUSTOMER_PAYMENT_MATCHES",
        data: matches.map((customer) => ({
          customerId: String(customer._id),
          customerName: customer.customerName,
          mobile: customer.mobile || "",
        })),
        reply: "একই নামে একাধিক কাস্টমার পাওয়া গেছে। মোবাইল নম্বর দিয়ে সঠিক কাস্টমারটি নির্দিষ্ট করুন।",
      };
    }

    return prepareCustomerPaymentPreview({
      customer: matches[0],
      amount,
      paymentMethod,
      adminId,
    });
  }

const customerStatementIntent =
  (
    /(হিসাব|স্টেটমেন্ট|লেনদেন|খতিয়ান|বিবরণ|statement|ledger|transaction|বাকি|বকেয়া|পাওনা)/i.test(text) &&
    /(কাস্টমার|customer|এর|র|হিসাব|লেনদেন|কাছে|মিয়ার|মিয়ার কাছে)/i.test(text)
  ) ||
  /কত টাকা (বাকি|বকেয়া|পাওনা)/i.test(text);
  if (customerStatementIntent) {
let customerSearch = text
  .replace(/^(কাস্টমার|customer)\s*/i, "")
  .replace(
    /(আমাকে|দেখাও|দেখতে চাই|দেখিয়ে দাও|দেখুন|সম্পূর্ণ|সব|বিস্তারিত|কত টাকা|টাকা|আছে|হয়েছে|হবে|বাকি|বকেয়া|পাওনা|হিসাব|স্টেটমেন্ট|লেনদেন|খতিয়ান|বিবরণ|statement|ledger|transaction)/gi,
    " "
  )
.replace(/কাছে/g, "")
.replace(/(মিয়া)র/g, "$1")
  .replace(/[?।,.]/g, " ")
  .replace(/\s+/g, " ")
  .trim();


    const result = await getCustomerStatement({
      search: customerSearch,
    });

    if (result.ambiguous) {
      const matches = result.customers
        .map(
          (customer, index) =>
            `${index + 1}. ${customer.customerName} | মোবাইল: ${customer.mobile || "নেই"}`
        )
        .join("\n");

      return {
        success: true,
        action: "CUSTOMER_STATEMENT_MATCHES",
        data: result.customers,
        reply: `${result.message}\n${matches}`,
      };
    }

    if (!result.success) {
      return {
        success: false,
        reply: result.message,
      };
    }

    const { customer, summary, transactions } = result;

    const transactionText = transactions
      .slice(-10)
      .reverse()
      .map(
        (item) =>
          `${new Date(item.date).toLocaleDateString("en-GB")} | ${item.type} | জমা: ${item.credit.toLocaleString("en-US")} | বিক্রি/দেনা: ${item.debit.toLocaleString("en-US")} | বাকি: ${item.balanceAfter.toLocaleString("en-US")}`
      )
      .join("\n");

    return {
      success: true,
      action: "CUSTOMER_STATEMENT",
      data: result,
      reply:
        `কাস্টমারের বিস্তারিত হিসাব:\n` +
        `নাম: ${customer.customerName}\n` +
        `মোবাইল: ${customer.mobile || "নেই"}\n` +
        `ঠিকানা: ${customer.address || "নেই"}\n\n` +
        `Opening Balance: ${summary.openingBalance.toLocaleString("en-US")} টাকা\n` +
        `মোট বিক্রি: ${summary.totalSales.toLocaleString("en-US")} টাকা\n` +
        `মোট জমা: ${summary.totalPayments.toLocaleString("en-US")} টাকা\n` +
        `Sales Return: ${summary.totalSalesReturn.toLocaleString("en-US")} টাকা\n` +
        `Adjustment: ${summary.totalAdjustments.toLocaleString("en-US")} টাকা\n` +
        `বর্তমান বকেয়া: ${summary.closingBalance.toLocaleString("en-US")} টাকা\n\n` +
        `সর্বশেষ ১০টি লেনদেন:\n${transactionText || "কোনো লেনদেন নেই।"}`,
    };
  }

  const customerListIntent =
    /(কাস্টমার|customer)/i.test(text) &&
    /(তালিকা|লিস্ট|দেখাও|দেখতে|list|show)/i.test(text);

const customerDueIntent =
  (
    /(কাস্টমার|customer)/i.test(text) &&
    /(বকেয়া|বাকি|পাওনা|due|outstanding)/i.test(text)
  ) ||
  /(কার কার টাকা বাকি|কার কাছে টাকা পাওনা|কাস্টমারদের বকেয়া)/i.test(text);
  if (customerListIntent || customerDueIntent) {
    const result = await getCustomerList({
      dueOnly: customerDueIntent,
      limit: 20,
    });

    const customerText = result.customers
      .map(
        (customer, index) =>
          `${index + 1}. ${customer.customerName} | মোবাইল: ${customer.mobile || "নেই"} | বকেয়া: ${customer.currentBalance.toLocaleString("en-US")} টাকা`
      )
      .join("\n");

    return {
      success: true,
      action: customerDueIntent
        ? "CUSTOMER_DUE_LIST"
        : "CUSTOMER_LIST",
      data: result.customers,
      reply: result.total
        ? `${result.message}\n${customerText}`
        : result.message,
    };
  }

  // Customer Update Intent
  const updateCommand = parseCustomerUpdateCommand(text);

  if (updateCommand) {
    const { customerName, updates } = updateCommand;

    const matches = await Customer.find({
      customerName: {
        $regex: `^${escapeRegex(customerName)}$`,
        $options: "i",
      },
    }).select(
      "customerName companyName contactPerson mobile alternateMobile address customerType notes isActive"
    );

    if (matches.length === 0) {
      return {
        success: true,
        action: "CUSTOMER_NOT_FOUND",
        reply: `এই নামে কোনো কাস্টমার পাওয়া যায়নি: ${customerName}`,
      };
    }

    if (matches.length > 1) {
      return {
        success: true,
        action: "CUSTOMER_UPDATE_MATCHES",
        data: matches,
        reply: `একই নামে ${matches.length} জন কাস্টমার পাওয়া গেছে। অনুগ্রহ করে মোবাইল নম্বর দিয়ে নির্দিষ্ট করুন।`,
      };
    }

    const customer = matches[0];

    const oldValues = {};

    for (const field of Object.keys(updates)) {
      oldValues[field] = customer[field] ?? "";
    }

    return {
      success: true,
      action: "UPDATE_CUSTOMER",
      needsConfirmation: true,
      customerId: String(customer._id),
      customerName: customer.customerName,
      updates,
      oldValues,
      reply:
        `কাস্টমারের তথ্য পরিবর্তনের প্রস্তাব:\n` +
        `নাম: ${customer.customerName}\n` +
        `আগের তথ্য: ${oldValues[Object.keys(updates)[0]] || "নেই"}\n` +
        `নতুন তথ্য: ${Object.values(updates)[0]}\n\n` +
        `আপনি কি পরিবর্তনটি সংরক্ষণ করতে চান?`,
    };
  }
  const sessionKey = String(adminId || "anonymous");
  let session = customerSessions.get(sessionKey);

  const customerIntent =
    /(কাস্টমার|customer)/i.test(text) &&
    /(যোগ|তৈরি|নতুন|add|create)/i.test(text);

  if (!session && !customerIntent) {
    return {
      success: true,
      action: "UNKNOWN",
      reply: "আমি এখন Customer তৈরি করার কাজ করতে পারি। নতুন কাস্টমার যোগ করতে বলুন।",
    };
  }

  if (!session) {
    session = {
      step: 0,
      customer: {
        customerType: "REGULAR",
        openingBalance: 0,
      },
      pendingDuplicate: null,
    };

    customerSessions.set(sessionKey, session);

    return {
      success: true,
      action: "COLLECT_CUSTOMER_INFO",
      needsMoreInfo: true,
      reply: fields[0].question,
    };
  }

  // আগের Duplicate সতর্কতার উত্তর
  if (session.pendingDuplicate) {
    const answer = normalizeText(text);

    if (/^(বাতিল|cancel|না|no)$/i.test(answer)) {
      customerSessions.delete(sessionKey);

      return {
        success: true,
        action: "CANCELLED",
        reply: "কাস্টমার তৈরি বাতিল করা হয়েছে।",
      };
    }

    if (/^(নতুন|হ্যাঁ|yes|continue|চালিয়ে যান)$/i.test(answer)) {
      const pending = session.pendingDuplicate;

      session.customer[pending.field] = pending.value;
      session.pendingDuplicate = null;
      session.step++;

    } else {
      return {
        success: true,
        needsMoreInfo: true,
        reply: "নতুন কাস্টমার হলে 'নতুন' বলুন, বাতিল করতে 'বাতিল' বলুন।",
      };
    }
  } else {
    const field = fields[session.step];

    if (!field) {
      customerSessions.delete(sessionKey);

      return {
        success: false,
        reply: "তথ্য সংগ্রহে সমস্যা হয়েছে। আবার শুরু করুন।",
      };
    }

    const value = text;
    const skip = /^(skip|বাদ|নেই|না)$/i.test(value);

    if (field.key === "customerName") {
      if (!value || skip) {
        return {
          success: true,
          needsMoreInfo: true,
          reply: "কাস্টমারের নাম অবশ্যই দিতে হবে।",
        };
      }
    }

    if (field.key === "customerType") {
      const type = value.toUpperCase();

      if (/^(REGULAR|WHOLESALE|RETAIL)$/.test(type)) {
        session.customer.customerType = type;
      } else if (/পাইকারি|WHOLESALE/i.test(value)) {
        session.customer.customerType = "WHOLESALE";
      } else if (/খুচরা|RETAIL/i.test(value)) {
        session.customer.customerType = "RETAIL";
      } else if (/সাধারণ|REGULAR/i.test(value)) {
        session.customer.customerType = "REGULAR";
      } else {
        return {
          success: true,
          needsMoreInfo: true,
          reply: "Regular, Wholesale অথবা Retail বলুন।",
        };
      }

      session.step++;
    } else if (field.key === "openingBalance") {
      const amount = Number(value.replace(/,/g, ""));

      if (!Number.isFinite(amount) || amount < 0) {
        return {
          success: true,
          needsMoreInfo: true,
          reply: "Opening Balance সঠিক সংখ্যায় বলুন। যেমন 5000।",
        };
      }

      session.customer.openingBalance = amount;
      session.step++;
    } else {
      const cleanValue = skip ? "" : value;

      if (field.key === "mobile" && cleanValue) {
        const mobile = normalizeMobile(cleanValue);

        if (!mobile) {
          return {
            success: true,
            needsMoreInfo: true,
            reply: "সঠিক মোবাইল নম্বর দিন অথবা Skip বলুন।",
          };
        }
      }

      if (cleanValue) {
        const duplicate = await findDuplicate(field.key, cleanValue);

        if (duplicate) {
          if (field.key === "mobile") {
            return {
              success: true,
              action: "DUPLICATE_CUSTOMER",
              duplicate: true,
              needsMoreInfo: true,
              existingCustomer: duplicate,
              reply: `এই মোবাইল নম্বরটি আগে থেকেই ${duplicate.customerName} নামের কাস্টমারের কাছে আছে। অন্য নম্বর দিন অথবা Skip বলুন।`,
            };
          }

          session.pendingDuplicate = {
            field: field.key,
            value: cleanValue,
          };

          return {
            success: true,
            action: "DUPLICATE_CUSTOMER",
            duplicate: true,
            needsMoreInfo: true,
            existingCustomer: duplicate,
            reply:
              field.key === "customerName"
                ? `এই নামে আগে থেকেই ${duplicate.customerName} নামের কাস্টমার আছে। এটি নতুন কাস্টমার হলে 'নতুন' বলুন, বাতিল করতে 'বাতিল' বলুন।`
                : `এই ঠিকানায় আগে থেকেই ${duplicate.customerName} নামের কাস্টমার আছে। নতুন কাস্টমার হলে 'নতুন' বলুন, বাতিল করতে 'বাতিল' বলুন।`,
          };
        }
      }

      session.customer[field.key] = cleanValue;
      session.step++;
    }
  }

  if (session.step < fields.length) {
    return {
      success: true,
      action: "COLLECT_CUSTOMER_INFO",
      needsMoreInfo: true,
      reply: fields[session.step].question,
    };
  }

  const result = prepareCustomerData(session.customer);
  customerSessions.delete(sessionKey);

  if (!result.success) {
    return {
      success: true,
      needsMoreInfo: true,
      reply: result.message,
    };
  }

  return {
    success: true,
    action: "CREATE_CUSTOMER",
    needsConfirmation: true,
    customer: result.customer,
    reply: `কাস্টমার তৈরির তথ্য প্রস্তুত। নাম: ${result.customer.customerName}। মোবাইল: ${result.customer.mobile || "নেই"}। ঠিকানা: ${result.customer.address || "নেই"}। ধরন: ${result.customer.customerType}। Opening Balance: ${result.customer.openingBalance} টাকা। সংরক্ষণ করব কি?`,
  };
}

