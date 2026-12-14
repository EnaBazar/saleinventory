
import { prepareCustomerData } from "./aiAgent.tools.js";

export function processAgentMessage(message) {
  const text = String(message || "").trim();

  if (!text) {
    return {
      success: false,
      reply: "আপনি কী কাজ করতে চান বলুন।",
    };
  }

  const customerIntent =
    /কাস্টমার|customer/i.test(text) &&
    /যোগ|তৈরি|নতুন|add|create/i.test(text);

  if (!customerIntent) {
    return {
      success: true,
      action: "UNKNOWN",
      reply: "আমি এখন Customer তৈরি করার কাজ শিখছি। নতুন কাস্টমার যোগ করতে বলুন।",
    };
  }

  const nameMatch =
    text.match(/নাম\s*[:：]?\s*([^,।]+)/i) ||
    text.match(/name\s*[:：]?\s*([^,।]+)/i);

  if (!nameMatch) {
    return {
      success: true,
      action: "CUSTOMER_NAME_REQUIRED",
      needsMoreInfo: true,
      reply: "নতুন কাস্টমারের নামটি বলুন।",
    };
  }

  const result = prepareCustomerData({
    customerName: nameMatch[1],
  });

  if (!result.success) {
    return {
      success: true,
      action: "CUSTOMER_NAME_REQUIRED",
      reply: result.message,
    };
  }

  return {
    success: true,
    action: result.action,
    needsConfirmation: true,
    customer: result.customer,
    reply: `নতুন কাস্টমার ${result.customer.customerName}। এই তথ্য সংরক্ষণ করব কি?`,
  };
}
