
import express from "express";
import mongoose from "mongoose";

import MokamLocation from "../../models/mokam/MokamLocation.js";
import MokamPurchase from "../../models/mokam/MokamPurchase.js";
import MokamFarmer from "../../models/mokam/MokamFarmer.js";
import { generateMokamNumber } from "../../services/mokam/numberService.js";

const router = express.Router();

const roundKg = (value) => Math.round(value * 1000) / 1000;

const getCreatedBy = (req) => ({
  adminId: req.admin?.adminId || null,
  adminName: req.admin?.name || "",
  adminUsername: req.admin?.username || "",
});

const escapeRegex = (value = "") =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// --------------------------------------------------
// LOCATIONS
// --------------------------------------------------

router.get("/locations", async (req, res) => {
  try {
    const locations = await MokamLocation.find()
      .sort({ locationName: 1 })
      .lean();

    return res.json({ success: true, locations });
  } catch (error) {
    console.error("Mokam location list error:", error);

    return res.status(500).json({
      success: false,
      message: "লোকেশন তালিকা লোড করা যায়নি",
    });
  }
});

router.post("/locations", async (req, res) => {
  try {
    const {
      locationName,
      locationType = "MOKAM",
      address = "",
      mobile = "",
      notes = "",
    } = req.body;

    if (!locationName || !locationName.trim()) {
      return res.status(400).json({
        success: false,
        message: "লোকেশনের নাম দিতে হবে",
      });
    }

    const cleanName = locationName.trim();

    const existing = await MokamLocation.findOne({
      locationName: {
        $regex: `^${escapeRegex(cleanName)}$`,
        $options: "i",
      },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "এই নামে লোকেশন আগে থেকেই আছে",
      });
    }

    const location = await MokamLocation.create({
      locationName: cleanName,
      locationType,
      address,
      mobile,
      notes,
      isActive: true,
      createdBy: getCreatedBy(req),
    });

    return res.status(201).json({
      success: true,
      message: "লোকেশন তৈরি হয়েছে",
      location,
    });
  } catch (error) {
    console.error("Mokam location create error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "লোকেশন তৈরি করা যায়নি",
    });
  }
});

// --------------------------------------------------
// CREATE PURCHASE
// --------------------------------------------------

router.post("/", async (req, res) => {
  let session;

  try {
    const {
      purchaseDate,
      mokamName,
      mokamMobile = "",
      senderName = "",
      senderMobile = "",
      products,
      otherCosts = [],
      notes = "",
    } = req.body;

    if (!mokamName?.trim()) {
      return res.status(400).json({
        success: false,
        message: "মোকামের নাম দিতে হবে",
      });
    }

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "কমপক্ষে একটি পণ্য দিতে হবে",
      });
    }

    if (!Array.isArray(otherCosts)) {
      return res.status(400).json({
        success: false,
        message: "অন্যান্য খরচের তথ্য সঠিক নয়",
      });
    }

    // Validate purchase products.
    // Location allocation is not required during Purchase Entry.
    const cleanProducts = products.map((product) => {
      if (
        !product.productName?.trim() ||
        !product.farmerName?.trim() ||
        !product.farmerAddress?.trim() ||
        !Array.isArray(product.bagWeights)
      ) {
        throw new Error(
          "পণ্য, কৃষক, ঠিকানা এবং বস্তার ওজনের তথ্য পরীক্ষা করুন"
        );
      }

      const bags = Number(product.bags);
      const weights = product.bagWeights.map(Number);
      const ratePerMon = Number(product.ratePerMon);

      if (!Number.isInteger(bags) || bags < 1) {
        throw new Error(
          `${product.productName}: সঠিক বস্তার সংখ্যা দিন`
        );
      }

      if (weights.length !== bags) {
        throw new Error(
          `${product.productName}: বস্তার সংখ্যা ও ওজনের সংখ্যা মিলছে না`
        );
      }

      if (
        weights.some(
          (weight) => !Number.isFinite(weight) || weight <= 0
        )
      ) {
        throw new Error(
          `${product.productName}: প্রতিটি বস্তার সঠিক ওজন দিন`
        );
      }

      if (!Number.isFinite(ratePerMon) || ratePerMon < 0) {
        throw new Error(
          `${product.productName}: সঠিক প্রতি মণ দর দিন`
        );
      }

      return {
        productName: product.productName.trim(),
        farmerName: product.farmerName.trim(),
        farmerAddress: product.farmerAddress.trim(),
        farmerMobile: product.farmerMobile?.trim() || "000",
        bags,
        bagWeights: weights,
        ratePerMon,
        locationAllocations: [],
      };
    });

    // Validate other costs.
    for (const cost of otherCosts) {
      if (
        !cost.description?.trim() ||
        !Number.isFinite(Number(cost.amount)) ||
        Number(cost.amount) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: "অন্যান্য খরচের তথ্য সঠিক নয়",
        });
      }
    }

    const cleanOtherCosts = otherCosts.map((cost) => ({
      description: cost.description.trim(),
      amount: Number(cost.amount),
    }));

    const purchaseNumber = await generateMokamNumber("purchase");
    const createdBy = getCreatedBy(req);

    session = await mongoose.startSession();

    let savedPurchase;

    await session.withTransaction(async () => {
      const purchase = new MokamPurchase({
        purchaseNumber,
        purchaseDate: purchaseDate || new Date(),
        mokamName: mokamName.trim(),
        mokamMobile,
        senderName,
        senderMobile,
        products: cleanProducts,
        otherCosts: cleanOtherCosts,
        notes,
        createdBy,
      });

      // Save or update Mokam farmers within the purchase transaction.
      for (const product of cleanProducts) {
        const farmerNameRegex = new RegExp(
          `^${escapeRegex(product.farmerName)}$`,
          "i"
        );

        const addressRegex = new RegExp(
          `^${escapeRegex(product.farmerAddress)}$`,
          "i"
        );

        await MokamFarmer.findOneAndUpdate(
          {
            farmerName: farmerNameRegex,
            address: addressRegex,
          },
          {
            $set: {
              farmerName: product.farmerName,
              address: product.farmerAddress,
              mobile: product.farmerMobile || "000",
              isActive: true,
            },
            $setOnInsert: {
              createdBy: req.admin?.adminId || undefined,
            },
          },
          {
            upsert: true,
            new: true,
            session,
            setDefaultsOnInsert: true,
          }
        );
      }

      // Purchase is saved as pending stock for later Chalan processing.
      // No MokamStock or MokamStockMovement is created here.
      await purchase.save({ session });

      savedPurchase = purchase;
    });

    return res.status(201).json({
      success: true,
      message: "Mokam Purchase সফলভাবে সংরক্ষণ হয়েছে",
      purchase: savedPurchase,
    });
  } catch (error) {
    console.error("Mokam purchase create error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Purchase সংরক্ষণ করা যায়নি",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});



// --------------------------------------------------
// EDIT PURCHASE
// --------------------------------------------------

router.put("/:id", async (req, res) => {
  let session;

  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Purchase ID সঠিক নয়",
      });
    }

    const {
      purchaseDate,
      mokamName,
      mokamMobile = "",
      senderName = "",
      senderMobile = "",
      products,
      otherCosts = [],
      notes = "",
    } = req.body;

    if (!mokamName?.trim()) {
      return res.status(400).json({
        success: false,
        message: "মোকামের নাম দিতে হবে",
      });
    }

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "কমপক্ষে একটি পণ্য দিতে হবে",
      });
    }

    if (!Array.isArray(otherCosts)) {
      return res.status(400).json({
        success: false,
        message: "অন্যান্য খরচের তথ্য সঠিক নয়",
      });
    }

    const cleanPurchaseDate = purchaseDate
      ? new Date(purchaseDate)
      : new Date();

    if (Number.isNaN(cleanPurchaseDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Purchase Date সঠিক নয়",
      });
    }

    const cleanProducts = products.map((product) => {
      if (
        !product.productName?.trim() ||
        !product.farmerName?.trim() ||
        !product.farmerAddress?.trim() ||
        !Array.isArray(product.bagWeights)
      ) {
        throw new Error(
          "পণ্য, কৃষক, ঠিকানা এবং বস্তার ওজনের তথ্য পরীক্ষা করুন"
        );
      }

      const bags = Number(product.bags);
      const weights = product.bagWeights.map(Number);
      const ratePerMon = Number(product.ratePerMon);

      if (!Number.isInteger(bags) || bags < 1) {
        throw new Error(
          `${product.productName}: সঠিক বস্তার সংখ্যা দিন`
        );
      }

      if (weights.length !== bags) {
        throw new Error(
          `${product.productName}: বস্তার সংখ্যা ও ওজনের সংখ্যা মিলছে না`
        );
      }

      if (
        weights.some(
          (weight) => !Number.isFinite(weight) || weight <= 0
        )
      ) {
        throw new Error(
          `${product.productName}: প্রতিটি বস্তার সঠিক ওজন দিন`
        );
      }

      if (!Number.isFinite(ratePerMon) || ratePerMon < 0) {
        throw new Error(
          `${product.productName}: সঠিক প্রতি মণ দর দিন`
        );
      }

      return {
        ...product,
        productName: product.productName.trim(),
        farmerName: product.farmerName.trim(),
        farmerAddress: product.farmerAddress.trim(),
        farmerMobile: product.farmerMobile?.trim() || "000",
        bags,
        bagWeights: weights,
        ratePerMon,
      };
    });

    for (const cost of otherCosts) {
      if (
        !cost.description?.trim() ||
        !Number.isFinite(Number(cost.amount)) ||
        Number(cost.amount) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: "অন্যান্য খরচের তথ্য সঠিক নয়",
        });
      }
    }

    const cleanOtherCosts = otherCosts.map((cost) => ({
      description: cost.description.trim(),
      amount: Number(cost.amount),
    }));

    session = await mongoose.startSession();

    let updatedPurchase;

    await session.withTransaction(async () => {
      const purchase = await MokamPurchase.findById(id).session(session);

      if (!purchase) {
        throw new Error("Purchase পাওয়া যায়নি");
      }

      if (purchase.status === "CANCELLED") {
        throw new Error("Cancelled Purchase Edit করা যাবে না");
      }

      const existingProducts = purchase.products;
      const existingProductMap = new Map(
        existingProducts.map((product) => [
          String(product._id),
          product,
        ])
      );

      const submittedIds = new Set();

      const updatedProducts = cleanProducts.map((product) => {
        const submittedId = product._id
          ? String(product._id)
          : null;

        let existingProduct = null;

        if (submittedId) {
          if (!mongoose.isValidObjectId(submittedId)) {
            throw new Error("Product ID সঠিক নয়");
          }

          existingProduct = existingProductMap.get(submittedId);

          if (!existingProduct) {
            throw new Error(
              "এই Purchase-এর মধ্যে Product ID পাওয়া যায়নি"
            );
          }

          if (submittedIds.has(submittedId)) {
            throw new Error("একই Product একাধিকবার দেওয়া হয়েছে");
          }

          submittedIds.add(submittedId);
        }

        const productWeight = roundKg(
          product.bagWeights.reduce(
            (sum, weight) => sum + weight,
            0
          )
        );

        const newTotalAmount = roundKg(
          (productWeight / 40) * product.ratePerMon
        );

        const oldPayments = existingProduct
          ? existingProduct.payments
          : [];

        const paidAmount = roundKg(
          oldPayments.reduce(
            (sum, payment) => sum + Number(payment.amount || 0),
            0
          )
        );

        if (paidAmount > newTotalAmount + 0.001) {
          throw new Error(
            `${product.productName}: আগের Payment ${paidAmount}, নতুন Amount ${newTotalAmount}। Payment-এর চেয়ে Amount কমানো যাবে না।`
          );
        }

        const oldAllocations = existingProduct
          ? existingProduct.locationAllocations || []
          : [];

        if (existingProduct && oldAllocations.length > 0) {
          const sameBags =
            Number(existingProduct.bags) === product.bags;

          const sameWeights =
            JSON.stringify(existingProduct.bagWeights) ===
            JSON.stringify(product.bagWeights);

          if (!sameBags || !sameWeights) {
            throw new Error(
              `${product.productName}: এই Product-এর Location Allocation আছে। তাই বস্তার সংখ্যা বা ওজন পরিবর্তন করা যাবে না।`
            );
          }
        }

        return {
          ...(existingProduct
            ? { _id: existingProduct._id }
            : {}),
          productName: product.productName,
          farmerName: product.farmerName,
          farmerAddress: product.farmerAddress,
          farmerMobile: product.farmerMobile,
          bags: product.bags,
          bagWeights: product.bagWeights,
          ratePerMon: product.ratePerMon,

          // আগের Payment ও Allocation অক্ষত থাকবে।
          payments: oldPayments,
          locationAllocations: oldAllocations,
        };
      });

      // Payment থাকা Product বাদ দেওয়া যাবে না।
      for (const oldProduct of existingProducts) {
        const oldId = String(oldProduct._id);

        if (!submittedIds.has(oldId)) {
          const hasPayment = (oldProduct.payments || []).length > 0;

          if (hasPayment) {
            throw new Error(
              `${oldProduct.productName}: এই Product-এ Payment আছে। তাই এটি বাদ দেওয়া যাবে না।`
            );
          }

          if (
            (oldProduct.locationAllocations || []).length > 0
          ) {
            throw new Error(
              `${oldProduct.productName}: এই Product-এর Location Allocation আছে। তাই এটি বাদ দেওয়া যাবে না।`
            );
          }
        }
      }

      // Farmer information update.
      for (const product of updatedProducts) {
        const farmerNameRegex = new RegExp(
          `^${escapeRegex(product.farmerName)}$`,
          "i"
        );

        const addressRegex = new RegExp(
          `^${escapeRegex(product.farmerAddress)}$`,
          "i"
        );

        await MokamFarmer.findOneAndUpdate(
          {
            farmerName: farmerNameRegex,
            address: addressRegex,
          },
          {
            $set: {
              farmerName: product.farmerName,
              address: product.farmerAddress,
              mobile: product.farmerMobile || "000",
              isActive: true,
            },
            $setOnInsert: {
              createdBy: req.admin?.adminId || undefined,
            },
          },
          {
            upsert: true,
            new: true,
            session,
            setDefaultsOnInsert: true,
          }
        );
      }

      purchase.purchaseDate = cleanPurchaseDate;
      purchase.mokamName = mokamName.trim();
      purchase.mokamMobile = mokamMobile;
      purchase.senderName = senderName;
      purchase.senderMobile = senderMobile;
      purchase.products = updatedProducts;
      purchase.otherCosts = cleanOtherCosts;
      purchase.notes = notes;

      await purchase.save({ session });

      updatedPurchase = purchase;
    });

    return res.json({
      success: true,
      message: "Mokam Purchase সফলভাবে Update হয়েছে",
      purchase: updatedPurchase,
    });
  } catch (error) {
    console.error("Mokam purchase update error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Purchase Update করা যায়নি",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});


// --------------------------------------------------
// PURCHASE LIST
// --------------------------------------------------

router.get("/", async (req, res) => {
  try {
    const {
      fromDate,
      toDate,
      search = "",
      page = 1,
      limit = 30,
    } = req.query;

    const filter = {};

    if (fromDate || toDate) {
      filter.purchaseDate = {};

      if (fromDate) {
        filter.purchaseDate.$gte = new Date(fromDate);
      }

      if (toDate) {
        const endDate = new Date(toDate);
        endDate.setHours(23, 59, 59, 999);
        filter.purchaseDate.$lte = endDate;
      }
    }

    if (search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");

      filter.$or = [
        { purchaseNumber: regex },
        { mokamName: regex },
        { senderName: regex },
        { "products.productName": regex },
        { "products.farmerName": regex },
      ];
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));

    const [purchases, total] = await Promise.all([
      MokamPurchase.find(filter)
        .sort({ purchaseDate: -1, createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),

      MokamPurchase.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      purchases,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    });
  } catch (error) {
    console.error("Mokam purchase list error:", error);

    return res.status(500).json({
      success: false,
      message: "Purchase তালিকা লোড করা যায়নি",
    });
  }
});

// --------------------------------------------------
// ADD FARMER PAYMENT
// --------------------------------------------------

router.post("/:id/products/:productId/payments", async (req, res) => {
  let session;

  try {
    const { id, productId } = req.params;

    const {
      amount,
      paymentDate,
      paymentMethod = "CASH",
      notes = "",
    } = req.body;

    if (
      !mongoose.isValidObjectId(id) ||
      !mongoose.isValidObjectId(productId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Purchase অথবা Product ID সঠিক নয়",
      });
    }

    const paymentAmount = Number(amount);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "সঠিক Payment Amount দিন",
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

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Payment Method সঠিক নয়",
      });
    }

    const cleanPaymentDate = paymentDate
      ? new Date(paymentDate)
      : new Date();

    if (Number.isNaN(cleanPaymentDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Payment Date সঠিক নয়",
      });
    }

    session = await mongoose.startSession();

    let updatedPurchase;
    let updatedProduct;

    await session.withTransaction(async () => {
      const purchase = await MokamPurchase.findById(id).session(session);

      if (!purchase) {
        throw new Error("Purchase পাওয়া যায়নি");
      }

      if (purchase.status === "CANCELLED") {
        throw new Error("Cancelled Purchase-এ Payment দেওয়া যাবে না");
      }

      const product = purchase.products.id(productId);

      if (!product) {
        throw new Error("এই Purchase-এ Product পাওয়া যায়নি");
      }

      const totalAmount = roundKg(
        (Number(product.totalWeightKg || 0) / 40) *
          Number(product.ratePerMon || 0)
      );

      const alreadyPaid = roundKg(
        (product.payments || []).reduce(
          (sum, payment) => sum + Number(payment.amount || 0),
          0
        )
      );

      const dueAmount = roundKg(
        Math.max(0, totalAmount - alreadyPaid)
      );

      if (paymentAmount > dueAmount + 0.001) {
        throw new Error(
          `Payment Amount Due-এর বেশি। বর্তমান Due: ${dueAmount}`
        );
      }

      product.payments.push({
        amount: roundKg(paymentAmount),
        paymentDate: cleanPaymentDate,
        paymentMethod,
        notes: String(notes || "").trim(),
        recordedBy: getCreatedBy(req),
      });

      await purchase.save({ session });

      updatedPurchase = purchase;
      updatedProduct = purchase.products.id(productId);
    });

    return res.json({
      success: true,
      message: "Payment সফলভাবে সংরক্ষণ হয়েছে",
      purchase: updatedPurchase,
      product: updatedProduct,
    });
  } catch (error) {
    console.error("Mokam farmer payment error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Payment সংরক্ষণ করা যায়নি",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// --------------------------------------------------
// PURCHASE DETAILS
// --------------------------------------------------

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Purchase ID সঠিক নয়",
      });
    }

    const purchase = await MokamPurchase.findById(
      req.params.id
    ).lean();

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: "Purchase পাওয়া যায়নি",
      });
    }

    return res.json({
      success: true,
      purchase,
    });
  } catch (error) {
    console.error("Mokam purchase details error:", error);

    return res.status(500).json({
      success: false,
      message: "Purchase details লোড করা যায়নি",
    });
  }
});

export default router;
