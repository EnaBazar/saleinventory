
import express from "express";
import mongoose from "mongoose";
import MokamPurchase from "../../models/mokam/MokamPurchase.js";

const router = express.Router();

// Calculate Other Costs
function calculateOtherCostsTotal(otherCosts) {
  return (Array.isArray(otherCosts) ? otherCosts : []).reduce(
    (sum, cost) => sum + Number(cost.amount || 0),
    0
  );
}

// Final Purchase Save
router.post("/", async (req, res) => {
  try {
    const {
      purchaseDate,
      mokamName,
      mokamMobile,
      senderName,
      senderMobile,
      notes,
      products,
      otherCosts,
    } = req.body;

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

    const cleanOtherCosts = Array.isArray(otherCosts)
      ? otherCosts
      : [];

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
      purchaseDate,
      mokamName,
      mokamMobile,
      senderName,
      senderMobile,
      notes,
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
        lotNo: purchase.lotNo,
        payments,
      };
    });

    const cleanOtherCosts = Array.isArray(otherCosts)
      ? otherCosts
      : [];

    const otherCostsTotal =
      calculateOtherCostsTotal(cleanOtherCosts);

    if (!Number.isFinite(otherCostsTotal) || otherCostsTotal < 0) {
      throw new Error("Invalid other costs amount");
    }

    const totalPurchaseAmount =
      totalProductAmount + otherCostsTotal;

    purchase.purchaseDate = purchaseDate || purchase.purchaseDate;
    purchase.mokamName = mokamName.trim();
    purchase.mokamMobile = mokamMobile || "";
    purchase.senderName = senderName || "";
    purchase.senderMobile = senderMobile || "";
    purchase.notes = notes || "";

    purchase.products = cleanProducts;
    purchase.otherCosts = cleanOtherCosts;

    purchase.totalProductAmount = totalProductAmount;
    purchase.totalPaid = totalPaid;
    purchase.totalDue = Math.max(0, totalPurchaseAmount - totalPaid);

    purchase.markModified("products");
    purchase.markModified("otherCosts");

    await purchase.save();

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

    payments.push({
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
