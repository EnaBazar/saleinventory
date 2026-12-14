
import { prepareCustomerData } from "./aiAgent.tools.js";
import Customer from "../../models/Customer.js";

const customerSessions = new Map();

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

export async function processAgentMessage(message, adminId) {
  const text = String(message || "").trim();

  if (!text) {
    return {
      success: false,
      reply: "আপনি কী কাজ করতে চান বলুন।",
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
