
import express from "express";
import mongoose from "mongoose";
import MokamPurchase from "../../models/mokam/MokamPurchase.js";
import MokamLocation from "../../models/mokam/MokamLocation.js";
import MokamAccountTransaction from "../../models/mokam/MokamAccountTransaction.js";
import MokamMasterInvoice from "../../models/mokam/MokamMasterInvoice.js";


const router = express.Router();

// Calculate Other Costs
function calculateOtherCostsTotal(otherCosts) {
  return (Array.isArray(otherCosts) ? otherCosts : []).reduce(
    (sum, cost) => sum + Number(cost.amount || 0),
    0
  );
}

// Normalize Other Costs
function normalizeOtherCosts(otherCosts) {
  const allowedMethods = [
    "CASH",
    "BANK",
    "BKASH",
    "NAGAD",
    "ROCKET",
    "OTHER",
  ];

  return (Array.isArray(otherCosts) ? otherCosts : []).map((cost) => {
    const requestedMethod = String(
      cost.paymentMethod || cost.method || "CASH"
    ).toUpperCase();

    return {
      ...cost,
      description: String(cost.description || "").trim(),
      amount: Number(cost.amount || 0),
      paymentMethod: allowedMethods.includes(requestedMethod)
        ? requestedMethod
        : "CASH",
    };
  });
}
// Create Mokam Account Transactions for Purchase Payments
async function createPurchasePaymentTransactions(purchase, admin) {
  const transactions = [];

  for (const product of purchase.products || []) {
    for (const payment of product.payments || []) {
      if (!payment.paymentId) {
        payment.paymentId = new mongoose.Types.ObjectId();
      }

      const existing = await MokamAccountTransaction.findOne({
        adminId: admin.adminId,
        purchasePaymentId: payment.paymentId,
      });

      if (existing) continue;

      transactions.push({
        adminId: admin.adminId,
        transactionNumber: `MA-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        transactionType: "PURCHASE_PAYMENT",
        transactionDate: payment.date || new Date(),
        amount: Number(payment.amount),
        paymentMethod: payment.method || "CASH",
        partyName: purchase.mokamName || "",
        purchaseId: purchase._id,
        purchaseNumber: purchase.lotNo || "",
        purchaseProductName: product.productName || "",
        purchasePaymentId: payment.paymentId,
        description: `Purchase Payment - ${product.productName || ""}`,
        notes: payment.note || "",
        createdBy: {
          adminId: admin.adminId,
          adminName: admin.name || "",
          adminUsername: admin.username || "",
        },
      });
    }
  }

  if (transactions.length) {
    await MokamAccountTransaction.insertMany(transactions);
  }

  purchase.markModified("products");
  await purchase.save();
}

// Get Admin Locations
router.get("/locations", async (req, res) => {
  try {
    const locations = await MokamLocation.find({
      adminId: req.admin.adminId,
    }).sort({ createdAt: -1 });

    return res.json({
      success: true,
      locations,
    });
  } catch (error) {
    console.error("Mokam Location Load Error:", error);

    return res.status(500).json({
      success: false,
      message: "Location list load failed",
    });
  }
});


// Create Admin Location
router.post("/locations", async (req, res) => {
  try {
    const {
      locationName,
      locationType,
      address,
      mobile,
      notes,
    } = req.body;

    const cleanName = String(locationName || "").trim();

    if (!cleanName) {
      return res.status(400).json({
        success: false,
        message: "Location name is required",
      });
    }

    const allowedTypes = [
      "MOKAM",
      "GODOWN",
      "COLD_STORAGE",
      "SHOP",
      "OTHER",
    ];

    const cleanType = String(locationType || "OTHER").toUpperCase();

    if (!allowedTypes.includes(cleanType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid location type",
      });
    }

    const existingLocation = await MokamLocation.findOne({
      adminId: req.admin.adminId,
      locationName: {
        $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
    });

    if (existingLocation) {
      return res.status(409).json({
        success: false,
        message: "This location already exists",
      });
    }

    const location = await MokamLocation.create({
      adminId: req.admin.adminId,
      locationName: cleanName,
      locationType: cleanType,
      address: String(address || "").trim(),
      mobile: String(mobile || "").trim(),
      notes: String(notes || "").trim(),
      createdBy: {
        adminId: req.admin.adminId,
        adminName: req.admin.name || "",
        adminUsername: req.admin.username || "",
      },
    });

    return res.status(201).json({
      success: true,
      message: "Location created successfully",
      location,
    });
  } catch (error) {
    console.error("Mokam Location Create Error:", error);

    return res.status(500).json({
      success: false,
      message: "Location creation failed",
    });
  }
});

// Final Purchase Save
router.post("/", async (req, res) => {
  try {
const {
  masterInvoiceId,
  purchaseDate,
  mokamName,
  mokamMobile,
  senderName,
  senderMobile,
  notes,
  products,
  otherCosts,
} = req.body;

let masterInvoice = null;

if (masterInvoiceId) {
  if (!mongoose.Types.ObjectId.isValid(masterInvoiceId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid Master Invoice ID",
    });
  }

  masterInvoice = await MokamMasterInvoice.findOne({
    _id: masterInvoiceId,
    adminId: req.admin.adminId,
  });

  if (!masterInvoice) {
    return res.status(404).json({
      success: false,
      message: "Master Invoice not found",
    });
  }
}
    if (!mokamName?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Mokam name is required",
      });
    }

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one product is required",
      });
    }

    let totalProductAmount = 0;
    let totalPaid = 0;

    const cleanProducts = products.map((product) => {
      const amount = Number(product.amount || 0);
      const payments = Array.isArray(product.payments)
        ? product.payments
        : [];

      const productPaid = payments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      if (
        !Number.isFinite(amount) ||
        amount < 0 ||
        !Number.isFinite(productPaid) ||
        productPaid < 0 ||
        productPaid > amount
      ) {
        throw new Error("Invalid product payment amount");
      }

      totalProductAmount += amount;
      totalPaid += productPaid;

      return {
        ...product,
        payments,
      };
    });

   const cleanOtherCosts = normalizeOtherCosts(otherCosts);

    const otherCostsTotal =
      calculateOtherCostsTotal(cleanOtherCosts);

    if (!Number.isFinite(otherCostsTotal) || otherCostsTotal < 0) {
      throw new Error("Invalid other costs amount");
    }

    // Generate Sequential Lot Number
    const lastPurchase = await MokamPurchase.findOne(
      { adminId: req.admin.adminId },
      { lotNo: 1 }
    ).sort({ createdAt: -1 });

    let nextLotNumber = 1;

    if (lastPurchase?.lotNo) {
      const lastNumber = Number(
        String(lastPurchase.lotNo).replace("LOT-", "")
      );

      if (Number.isFinite(lastNumber)) {
        nextLotNumber = lastNumber + 1;
      }
    }

    const lotNo = `LOT-${String(nextLotNumber).padStart(3, "0")}`;

    const productsWithLotNo = cleanProducts.map((product) => ({
      ...product,
      lotNo,
    }));

    const totalPurchaseAmount =
      totalProductAmount + otherCostsTotal;
const purchase = await MokamPurchase.create({
  adminId: new mongoose.Types.ObjectId(req.admin.adminId),

  masterInvoiceId: masterInvoice?._id || null,
  supplierName: masterInvoice?.supplierName || "",
  supplierMobile: masterInvoice?.supplierMobile || "",

  lotNo,
      purchaseDate: purchaseDate || new Date(),
      mokamName: mokamName.trim(),
      mokamMobile: mokamMobile || "",
      senderName: senderName || "",
      senderMobile: senderMobile || "",
      notes: notes || "",
      products: productsWithLotNo,
      otherCosts: cleanOtherCosts,
      totalProductAmount,
      totalPaid,
      totalDue: Math.max(0, totalPurchaseAmount - totalPaid),
    });
    await createPurchasePaymentTransactions(purchase, req.admin);
    return res.status(201).json({
      success: true,
      message: "Final Purchase Saved Successfully",
      purchase,
    });
  } catch (error) {
    console.error("Final Mokam Purchase Save Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Final Purchase Save Failed",
    });
  }
});


// Search Previous Product Names
router.get("/products/search", async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();

    if (!search) {
      return res.json({
        success: true,
        products: [],
      });
    }

    const purchases = await MokamPurchase.find(
      { adminId: req.admin.adminId },
      { products: 1, _id: 0 }
    );

    const productNames = new Set();

    purchases.forEach((purchase) => {
      (purchase.products || []).forEach((product) => {
        const name = String(product.productName || "").trim();

        if (name && name.toLowerCase().includes(search.toLowerCase())) {
          productNames.add(name);
        }
      });
    });

    return res.json({
      success: true,
      products: [...productNames].slice(0, 10),
    });
  } catch (error) {
    console.error("Mokam Product Search Error:", error);

    return res.status(500).json({
      success: false,
      message: "Product search failed",
    });
  }
});


// Update Final Purchase
router.put("/:purchaseId", async (req, res) => {
 
 
  try {
    const { purchaseId } = req.params;

    const {
  masterInvoiceId,
  purchaseDate,
  mokamName,
  mokamMobile,
  products,
  otherCosts,
} = req.body;

    if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Purchase ID",
      });
    }

    if (!mokamName?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Mokam name is required",
      });
    }

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one product is required",
      });
    }

    const purchase = await MokamPurchase.findOne({
      _id: purchaseId,
      adminId: req.admin.adminId,
    });

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: "Purchase not found",
      });
    }

    let totalProductAmount = 0;
    let totalPaid = 0;

    const existingProducts = purchase.products || [];

    // Prevent removing products that already have payments
    const incomingLocalIds = new Set(
      products.map((product) => String(product.localId || ""))
    );

    for (const oldProduct of existingProducts) {
      const oldPayments = Array.isArray(oldProduct.payments)
        ? oldProduct.payments
        : [];

      if (
        oldPayments.length > 0 &&
        !incomingLocalIds.has(String(oldProduct.localId || ""))
      ) {
        return res.status(400).json({
          success: false,
          message: `Cannot remove ${oldProduct.productName || "product"} because it has payment history`,
        });
      }
    }

    const cleanProducts = products.map((product) => {
      const amount = Number(product.amount || 0);

      const oldProduct = existingProducts.find(
        (item) =>
          String(item.localId || "") ===
          String(product.localId || "")
      );

      // Always preserve saved payment history from database
      const payments = Array.isArray(oldProduct?.payments)
        ? oldProduct.payments
        : [];

      const productPaid = payments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      if (
        !Number.isFinite(amount) ||
        amount < 0 ||
        !Number.isFinite(productPaid) ||
        productPaid < 0 ||
        productPaid > amount
      ) {
        throw new Error(
          `Invalid amount or amount is less than paid amount for ${product.productName || "product"}`
        );
      }

      totalProductAmount += amount;
      totalPaid += productPaid;

      return {
        ...product,
        lotNo: purchase.lotNo,
        payments,
      };
    });

    const cleanOtherCosts = normalizeOtherCosts(otherCosts);

    const otherCostsTotal =
      calculateOtherCostsTotal(cleanOtherCosts);

    if (!Number.isFinite(otherCostsTotal) || otherCostsTotal < 0) {
      throw new Error("Invalid other costs amount");
    }

    const totalPurchaseAmount =
      totalProductAmount + otherCostsTotal;
if (masterInvoiceId) {
  if (!mongoose.Types.ObjectId.isValid(masterInvoiceId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid Master Invoice ID",
    });
  }

  const masterInvoice = await MokamMasterInvoice.findOne({
    _id: masterInvoiceId,
    adminId: req.admin.adminId,
  });

  if (!masterInvoice) {
    return res.status(404).json({
      success: false,
      message: "Master Invoice not found",
    });
  }

  purchase.masterInvoiceId = masterInvoice._id;
  purchase.supplierName = masterInvoice.supplierName || "";
  purchase.supplierMobile = masterInvoice.supplierMobile || "";
}

purchase.purchaseDate = purchaseDate || purchase.purchaseDate;
purchase.mokamName = mokamName.trim();
purchase.mokamMobile = mokamMobile || "";

    purchase.products = cleanProducts;
    purchase.otherCosts = cleanOtherCosts;

    purchase.totalProductAmount = totalProductAmount;
    purchase.totalPaid = totalPaid;
    purchase.totalDue = Math.max(0, totalPurchaseAmount - totalPaid);

    purchase.markModified("products");
    purchase.markModified("otherCosts");

    await purchase.save();
    await createPurchasePaymentTransactions(purchase, req.admin);
    return res.json({
      success: true,
      message: "Purchase Updated Successfully",
      purchase,
    });
  } catch (error) {
    console.error("Final Mokam Purchase Update Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Purchase Update Failed",
    });
  }
});


// Get Final Purchase List
router.get("/", async (req, res) => {
  try {
    const purchases = await MokamPurchase.find({
      adminId: req.admin.adminId,
    }).sort({ purchaseDate: -1, createdAt: -1 });

    return res.json({
      success: true,
      purchases,
    });
  } catch (error) {
    console.error("Final Mokam Purchase Load Error:", error);

    return res.status(500).json({
      success: false,
      message: "Purchase list load failed",
    });
  }
});


// Add Payment to Final Purchase Product
router.post("/:purchaseId/products/:localId/payments", async (req, res) => {
  try {
    const { purchaseId, localId } = req.params;
    const { amount, date, method, note } = req.body;

    if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Purchase ID",
      });
    }

    const paymentAmount = Number(amount);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid payment amount required",
      });
    }

    const allowedMethods = [
      "CASH",
      "BANK",
      "BKASH",
      "NAGAD",
      "ROCKET",
      "OTHER",
    ];

    if (!allowedMethods.includes(method)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method",
      });
    }

    const purchase = await MokamPurchase.findOne({
      _id: purchaseId,
      adminId: req.admin.adminId,
    });

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: "Purchase not found",
      });
    }

    const productIndex = purchase.products.findIndex(
      (product) => String(product.localId) === String(localId)
    );

    if (productIndex === -1) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const product = purchase.products[productIndex];
    const productAmount = Number(product.amount || 0);

    const payments = Array.isArray(product.payments)
      ? product.payments
      : [];

    const alreadyPaid = payments.reduce(
      (sum, payment) => sum + Number(payment.amount || 0),
      0
    );

    const due = Math.max(0, productAmount - alreadyPaid);

    if (paymentAmount > due) {
      return res.status(400).json({
        success: false,
        message: `Maximum payable amount is ${due}`,
      });
    }

       const paymentId = new mongoose.Types.ObjectId();

    payments.push({
      paymentId,
      amount: paymentAmount,
      date: date || new Date(),
      method,
      note: note || "",
      createdAt: new Date(),
    });

    purchase.products[productIndex] = {
      ...product,
      payments,
    };

    purchase.markModified("products");

    purchase.totalPaid = purchase.products.reduce(
      (sum, item) =>
        sum +
        (Array.isArray(item.payments)
          ? item.payments.reduce(
              (paid, payment) =>
                paid + Number(payment.amount || 0),
              0
            )
          : 0),
      0
    );

    const otherCostsTotal =
      calculateOtherCostsTotal(purchase.otherCosts);

    const totalPurchaseAmount =
      Number(purchase.totalProductAmount || 0) + otherCostsTotal;

    purchase.totalDue = Math.max(
      0,
      totalPurchaseAmount - purchase.totalPaid
    );

    await purchase.save();
    await createPurchasePaymentTransactions(purchase, req.admin);
    return res.json({
      success: true,
      message: "Payment saved successfully",
      purchase,
    });
  } catch (error) {
    console.error("Mokam Product Payment Error:", error);

    return res.status(500).json({
      success: false,
      message: "Payment save failed",
    });
  }
});


// Get market-wise Due List
router.get("/due-list", async (req, res) => {
  try {
    const dueList = await MokamPurchase.aggregate([
      {
        $match: {
          adminId: new mongoose.Types.ObjectId(req.admin.adminId),
          totalDue: { $gt: 0 },
        },
      },
      {
        $addFields: {
          otherCostsTotal: {
            $reduce: {
              input: { $ifNull: ["$otherCosts", []] },
              initialValue: 0,
              in: {
                $add: [
                  "$$value",
                  { $convert: {
                    input: "$$this.amount",
                    to: "double",
                    onError: 0,
                    onNull: 0,
                  }},
                ],
              },
            },
          },
        },
      },
      {
        $group: {
          _id: "$mokamName",
          totalPurchase: {
            $sum: {
              $add: [
                { $ifNull: ["$totalProductAmount", 0] },
                "$otherCostsTotal",
              ],
            },
          },
          totalPaid: { $sum: "$totalPaid" },
          totalDue: { $sum: "$totalDue" },
          purchaseCount: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          mokamName: "$_id",
          totalPurchase: 1,
          totalPaid: 1,
          totalDue: 1,
          purchaseCount: 1,
        },
      },
      {
        $sort: { totalDue: -1 },
      },
    ]);

    return res.json({
      success: true,
      dueList,
    });
  } catch (error) {
    console.error("Mokam Due List Error:", error);

    return res.status(500).json({
      success: false,
      message: "Due list load failed",
    });
  }
});

export default router;
