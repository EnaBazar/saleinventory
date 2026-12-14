
const CUSTOMER_TYPES = ["REGULAR", "WHOLESALE", "RETAIL"];

export function prepareCustomerData(data = {}) {
  const customerName = String(data.customerName || "").trim();

  if (!customerName) {
    return {
      success: false,
      needsMoreInfo: true,
      message: "কাস্টমারের নামটি বলুন।",
    };
  }

  const customerType = String(
    data.customerType || "REGULAR"
  ).trim().toUpperCase();

  if (!CUSTOMER_TYPES.includes(customerType)) {
    return {
      success: false,
      needsMoreInfo: true,
      message: "কাস্টমারের ধরন সঠিক নয়।",
    };
  }

  const openingBalance = Number(data.openingBalance || 0);

  if (!Number.isFinite(openingBalance)) {
    return {
      success: false,
      needsMoreInfo: true,
      message: "Opening Balance সঠিকভাবে দিন।",
    };
  }

  const customer = {
    customerName,
    companyName: String(data.companyName || "").trim(),
    contactPerson: String(data.contactPerson || "").trim(),
    mobile: String(data.mobile || "").trim(),
    alternateMobile: String(data.alternateMobile || "").trim(),
    address: String(data.address || "").trim(),
    customerType,
    openingBalance,
    notes: String(data.notes || "").trim(),
  };

  return {
    success: true,
    needsConfirmation: true,
    action: "CREATE_CUSTOMER",
    customer,
    message: "কাস্টমারের তথ্য প্রস্তুত। সংরক্ষণের আগে নিশ্চিত করুন।",
  };
}
