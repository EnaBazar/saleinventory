import Customer from "../../models/Customer.js";
import CustomerLedger from "../../models/CustomerLedger.js";

export async function getCustomerList({
  search = "",
  dueOnly = false,
  limit = 20,
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);

  const query = { isActive: { $ne: false } };

  if (search.trim()) {
    const regex = new RegExp(
      search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    );

    query.$or = [
      { customerName: regex },
      { companyName: regex },
      { mobile: regex },
    ];
  }

  const customers = await Customer.find(query)
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  if (!customers.length) {
    return {
      success: true,
      total: 0,
      customers: [],
      message: "কোনো কাস্টমার পাওয়া যায়নি।",
    };
  }

  const customerIds = customers.map((customer) => customer._id);

  const ledgerSummary = await CustomerLedger.aggregate([
    {
      $match: {
        customerId: { $in: customerIds },
        isVoided: { $ne: true },
      },
    },
    {
      $group: {
        _id: "$customerId",
        totalDebit: { $sum: "$debit" },
        totalCredit: { $sum: "$credit" },
      },
    },
  ]);

  const summaryMap = new Map(
    ledgerSummary.map((item) => [String(item._id), item])
  );

  let result = customers.map((customer) => {
    const summary = summaryMap.get(String(customer._id));

    const totalDebit = Number(summary?.totalDebit || 0);
    const totalCredit = Number(summary?.totalCredit || 0);

    const currentBalance =
      Number(customer.openingBalance || 0) +
      totalDebit -
      totalCredit;

    return {
      id: String(customer._id),
      customerName: customer.customerName,
      mobile: customer.mobile || "",
      customerType: customer.customerType,
      totalDebit,
      totalCredit,
      currentBalance,
    };
  });

  if (dueOnly) {
    result = result.filter((customer) => customer.currentBalance > 0);
  }

  return {
    success: true,
    total: result.length,
    customers: result,
    message: dueOnly
      ? "কাস্টমারদের বকেয়া তালিকা পাওয়া গেছে।"
      : "কাস্টমার তালিকা পাওয়া গেছে।",
  };
}

export async function getCustomerStatement({
  search = "",
} = {}) {
  const customerName = String(search).trim();

  if (!customerName) {
    return {
      success: false,
      message: "কাস্টমারের নাম দিন।",
    };
  }

  const escapedName = customerName.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );

  const exactRegex = new RegExp(`^${escapedName}$`, "i");

  let customers = await Customer.find({
    isActive: { $ne: false },
    customerName: exactRegex,
  })
    .limit(10)
    .lean();

  if (customers.length === 0) {
    const partialRegex = new RegExp(escapedName, "i");

    customers = await Customer.find({
      isActive: { $ne: false },
      $or: [
        { customerName: partialRegex },
        { companyName: partialRegex },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
  }

  if (customers.length === 0) {
    return {
      success: false,
      message: "এই নামে কোনো কাস্টমার পাওয়া যায়নি।",
    };
  }

  if (customers.length > 1) {
    return {
      success: false,
      ambiguous: true,
      customers: customers.map((customer) => ({
        id: String(customer._id),
        customerName: customer.customerName,
        companyName: customer.companyName || "",
        mobile: customer.mobile || "",
      })),
      message: "একাধিক কাস্টমার পাওয়া গেছে। সঠিক কাস্টমারটি নির্বাচন করুন।",
    };
  }

  const customer = customers[0];

  const ledger = await CustomerLedger.find({
    customerId: customer._id,
    isVoided: { $ne: true },
  })
    .sort({
      transactionDate: 1,
      createdAt: 1,
      _id: 1,
    })
    .lean();

  let runningBalance = Number(customer.openingBalance || 0);

  let totalSales = 0;
  let totalPayments = 0;
  let totalSalesReturn = 0;
  let totalAdjustments = 0;
  let totalDebit = 0;
  let totalCredit = 0;

  const transactions = ledger.map((transaction) => {
    const debit = Number(transaction.debit || 0);
    const credit = Number(transaction.credit || 0);

    runningBalance += debit - credit;
    totalDebit += debit;
    totalCredit += credit;

    if (transaction.type === "SALE") totalSales += debit;
    if (transaction.type === "PAYMENT") totalPayments += credit;
    if (transaction.type === "SALE_RETURN") {
      totalSalesReturn += credit;
    }
    if (transaction.type === "ADJUSTMENT") {
      totalAdjustments += debit - credit;
    }

    return {
      date: transaction.transactionDate,
      type: transaction.type,
      description: transaction.description || "",
      debit,
      credit,
      balanceAfter: Number(runningBalance.toFixed(2)),
    };
  });

  return {
    success: true,
    customer: {
      id: String(customer._id),
      customerName: customer.customerName,
      companyName: customer.companyName || "",
      mobile: customer.mobile || "",
      alternateMobile: customer.alternateMobile || "",
      address: customer.address || "",
      customerType: customer.customerType,
    },
    summary: {
      openingBalance: Number(
        Number(customer.openingBalance || 0).toFixed(2)
      ),
      totalSales: Number(totalSales.toFixed(2)),
      totalPayments: Number(totalPayments.toFixed(2)),
      totalSalesReturn: Number(totalSalesReturn.toFixed(2)),
      totalAdjustments: Number(totalAdjustments.toFixed(2)),
      totalDebit: Number(totalDebit.toFixed(2)),
      totalCredit: Number(totalCredit.toFixed(2)),
      closingBalance: Number(runningBalance.toFixed(2)),
    },
    transactions,
  };
}