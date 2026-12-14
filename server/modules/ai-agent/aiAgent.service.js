
import { prepareCustomerData } from "./aiAgent.tools.js";

const customerSessions = new Map();


const fields = [
  {
    key: "customerName",
    label: "কাস্টমারের নাম",
    question: "কাস্টমারের নামটি বলুন।"
  },
  {
    key: "mobile",
    label: "মোবাইল নম্বর",
    question: "কাস্টমারের মোবাইল নম্বরটি বলুন। না থাকলে Skip বলুন।"
  },
  {
    key: "contactPerson",
    label: "Contact Person",
    question: "Contact Person-এর নাম বলুন। না থাকলে Skip বলুন।"
  },
  {
    key: "address",
    label: "ঠিকানা",
    question: "কাস্টমারের ঠিকানা বলুন। না থাকলে Skip বলুন।"
  },
  {
    key: "customerType",
    label: "কাস্টমারের ধরন",
    question: "কাস্টমারের ধরন বলুন: Regular, Wholesale, নাকি Retail?"
  },
  {
    key: "openingBalance",
    label: "Opening Balance",
    question: "Opening Balance কত? না থাকলে 0 বলুন।"
  },
];


export function processAgentMessage(message, adminId) {
  const text = String(message || "").trim();

  if (!text) {
    return {
      success: false,
      reply: "আপনি কী কাজ করতে চান বলুন।",
    };
  }

  const sessionKey = String(adminId);
  let session = customerSessions.get(sessionKey);

  const customerIntent =
    /কাস্টমার|customer/i.test(text) &&
    /যোগ|তৈরি|নতুন|add|create/i.test(text);

  if (!session && !customerIntent) {
    return {
      success: true,
      action: "UNKNOWN",
      reply: "আমি এখন Customer তৈরি করার কাজ শিখছি। নতুন কাস্টমার যোগ করতে বলুন।",
    };
  }

  if (!session) {
    session = {
      step: 0,
      customer: {
        customerType: "REGULAR",
        openingBalance: 0,
      },
    };

    customerSessions.set(sessionKey, session);

    const nameMatch =
      text.match(/নাম\s*[:：]?\s*([^,।]+)/i) ||
      text.match(/name\s*[:：]?\s*([^,।]+)/i);

    if (nameMatch) {
      session.customer.customerName = nameMatch[1].trim();
      session.step = 1;
    }
  } else {
    const field = fields[session.step];

    if (!field) {
      customerSessions.delete(sessionKey);
      return {
        success: false,
        reply: "তথ্য সংগ্রহে সমস্যা হয়েছে। আবার নতুন করে শুরু করুন।",
      };
    }

    const value = text.trim();
    const skip = /^(skip|বাদ|নেই|না)$/i.test(value);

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
    } else if (field.key === "customerName") {
      if (!value || skip) {
        return {
          success: true,
          needsMoreInfo: true,
          reply: "কাস্টমারের নামটি অবশ্যই দিতে হবে।",
        };
      }

      session.customer.customerName = value;
    } else {
      session.customer[field.key] = skip ? "" : value;
    }

    session.step += 1;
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
