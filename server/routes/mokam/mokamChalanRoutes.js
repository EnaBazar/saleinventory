
import express from "express";
import mongoose from "mongoose";

import MokamPurchase from "../../models/mokam/MokamPurchase.js";
import MokamLocation from "../../models/mokam/MokamLocation.js";
import MokamStock from "../../models/mokam/MokamStock.js";
import MokamStockMovement from "../../models/mokam/MokamStockMovement.js";
import MokamChalan from "../../models/mokam/MokamChalan.js";
import MokamAccountTransaction from "../../models/mokam/MokamAccountTransaction.js";
import MokamMasterInvoice from "../../models/mokam/MokamMasterInvoice.js";


const router = express.Router();

const getAdminId = (req) => req.admin?.adminId;

const getCreatedBy = (req) => ({
  adminId: getAdminId(req),
  adminName: req.admin?.adminName || "",
  adminUsername: req.admin?.adminUsername || "",
});

const toNumber = (value) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

const sumWeights = (weights = []) =>
  weights.reduce((sum, weight) => sum + toNumber(weight), 0);

const validWeights = (weights) =>
  Array.isArray(weights) &&
  weights.length > 0 &&
  weights.every(
    (weight) =>
      Number.isFinite(Number(weight)) && Number(weight) > 0
  );

const sameWeights = (a = [], b = []) =>
  a.length === b.length &&
  a.every((weight, index) => Number(weight) === Number(b[index]));

const validBagCount = (value) =>
  Number.isInteger(Number(value)) && Number(value) > 0;

const roundAmount = (value) =>
  Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;

const generateChalanNumber = async (adminId) => {
  const date = new Date();

  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  for (let attempt = 1; attempt <= 5; attempt++) {
    const number = `CH-${String(adminId)
      .slice(-6)
      .toUpperCase()}-${datePart}-${Date.now()}-${attempt}`;

    if (!(await MokamChalan.exists({ chalanNumber: number }))) {
      return number;
    }
  }

  throw new Error("Challan number তৈরি করা যায়নি। আবার চেষ্টা করুন।");
};

// ------------------------------------------------------
// PURCHASE COST CALCULATION
// ------------------------------------------------------

const getPurchaseCostSnapshot = (purchase, product) => {
  const productWeights = (product?.bagWeights || []).map(Number);

  const productTotalKg = sumWeights(productWeights);

  const allProductsKg = (purchase?.products || []).reduce(
    (total, item) => total + sumWeights(item?.bagWeights || []),
    0
  );

  const totalPurchaseCost = (purchase?.otherCosts || []).reduce(
    (total, item) => total + toNumber(item?.amount),
    0
  );

  const purchaseProductAmount = toNumber(product?.amount);

  const allocatedPurchaseCost =
    allProductsKg > 0
      ? roundAmount(
          (totalPurchaseCost * productTotalKg) / allProductsKg
        )
      : 0;

  let purchaseRatePerKg = 0;

  if (productTotalKg > 0) {
    const totalProductCost =
      purchaseProductAmount + allocatedPurchaseCost;

    if (totalProductCost > 0) {
      purchaseRatePerKg = totalProductCost / productTotalKg;
    } else if (toNumber(product?.ratePerMon) > 0) {
      purchaseRatePerKg = toNumber(product.ratePerMon) / 40;
    }
  }

  return {
    purchaseProductAmount: roundAmount(purchaseProductAmount),
    allocatedPurchaseCost: roundAmount(allocatedPurchaseCost),
    purchaseTotalKg: roundAmount(productTotalKg),
    purchaseRatePerKg: roundAmount(purchaseRatePerKg),
  };
};

const getStockCostSnapshot = async (stock, adminId, session) => {
  const savedRate = toNumber(stock.purchaseRatePerKg);

  if (
    savedRate > 0 &&
    toNumber(stock.purchaseTotalKg) > 0
  ) {
    return {
      purchaseProductAmount: toNumber(stock.purchaseProductAmount),
      allocatedPurchaseCost: toNumber(stock.allocatedPurchaseCost),
      purchaseTotalKg: toNumber(stock.purchaseTotalKg),
      purchaseRatePerKg: savedRate,
    };
  }

  if (!stock.purchaseId) {
    return {
      purchaseProductAmount: 0,
      allocatedPurchaseCost: 0,
      purchaseTotalKg: 0,
      purchaseRatePerKg: 0,
    };
  }

  const purchase = await MokamPurchase.findOne({
    _id: stock.purchaseId,
    adminId,
  }).session(session);

  const product = purchase?.products?.[
    Number(stock.purchaseProductIndex)
  ];

  if (!purchase || !product) {
    return {
      purchaseProductAmount: 0,
      allocatedPurchaseCost: 0,
      purchaseTotalKg: 0,
      purchaseRatePerKg: 0,
    };
  }

  return getPurchaseCostSnapshot(purchase, product);
};

// ------------------------------------------------------
// CHALLAN COSTS
// ------------------------------------------------------

const normalizeCosts = (body) => {
  const transport = toNumber(body.transportCost);
  const commission = toNumber(body.commission);
  const labour = toNumber(body.labour);
  const previousCash = toNumber(body.previousCash);

  const otherCosts = Array.isArray(body.otherCosts)
    ? body.otherCosts
        .filter(
          (item) =>
            item.description && toNumber(item.amount) > 0
        )
        .map((item) => ({
          description: String(item.description).trim(),
          amount: toNumber(item.amount),
        }))
    : toNumber(body.otherCosts) > 0
      ? [
          {
            description: "Other Cost",
            amount: toNumber(body.otherCosts),
          },
        ]
      : [];

  const otherTotal = otherCosts.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  if (
    [transport, commission, labour, previousCash, otherTotal].some(
      (value) => value < 0
    )
  ) {
    throw new Error("খরচের পরিমাণ ঋণাত্মক হতে পারবে না।");
  }

  return {
    transport,
    commission,
    labour,
    previousCash,
    otherCosts,
    totalOtherCost:
      transport + commission + labour + otherTotal,
  };
};

const getMovementDate = (value) => {
  const date = value ? new Date(value) : new Date();

  if (Number.isNaN(date.getTime())) {
    throw new Error("Challan Date সঠিক নয়।");
  }

  return date;
};

const getDestination = async (locationId, adminId, session) => {
  if (!mongoose.Types.ObjectId.isValid(locationId)) {
    throw new Error("Destination Store নির্বাচন করুন।");
  }

  const destination = await MokamLocation.findOne({
    _id: locationId,
    adminId,
    isActive: { $ne: false },
  }).session(session);

  if (!destination) {
    throw new Error("Destination Store পাওয়া যায়নি।");
  }

  return destination;
};

// ------------------------------------------------------
// SOURCE GROUPS
// ------------------------------------------------------

const buildSourceGroups = async ({
  adminId,
  purchaseSources = [],
  stockSources = [],
  session,
  excludeChalanId = null,
}) => {
  if (
    !Array.isArray(purchaseSources) ||
    !Array.isArray(stockSources)
  ) {
    throw new Error("Source selection সঠিক নয়।");
  }

  if (!purchaseSources.length && !stockSources.length) {
    throw new Error("কমপক্ষে একটি Source নির্বাচন করুন।");
  }

  const groups = [];
  const purchaseKeys = new Set();
  const stockIds = new Set();

  // PURCHASE SOURCES
  for (const source of purchaseSources) {
    if (
      !mongoose.Types.ObjectId.isValid(source.purchaseId) ||
      !Number.isInteger(Number(source.purchaseProductIndex)) ||
      Number(source.purchaseProductIndex) < 0 ||
      !mongoose.Types.ObjectId.isValid(source.locationId) ||
      !validBagCount(source.bags)
    ) {
      throw new Error(
        "Purchase Source-এর Store অথবা Bag সংখ্যা সঠিক নয়।"
      );
    }

    const index = Number(source.purchaseProductIndex);
    const key = `${source.purchaseId}_${index}`;

    if (purchaseKeys.has(key)) {
      throw new Error(
        "একই Purchase Lot একাধিকবার নির্বাচন করা হয়েছে।"
      );
    }

    purchaseKeys.add(key);

    const purchase = await MokamPurchase.findOne({
      _id: source.purchaseId,
      adminId,
    }).session(session);

    if (!purchase) {
      throw new Error("নির্বাচিত Purchase পাওয়া যায়নি।");
    }

    const product = purchase.products?.[index];

    if (!product) {
      throw new Error("Purchase-এর Product পাওয়া যায়নি।");
    }

    const sourceLocation = await MokamLocation.findOne({
      _id: source.locationId,
      adminId,
      isActive: { $ne: false },
    }).session(session);

    if (!sourceLocation) {
      throw new Error("Purchase-এর Source Store পাওয়া যায়নি।");
    }

    const alreadyStocked = await MokamStock.exists({
      adminId,
      purchaseId: purchase._id,
      purchaseProductIndex: index,
    }).session(session);

    if (alreadyStocked) {
      throw new Error(
        `${product.productName || "এই Lot"} ইতিমধ্যে Store Stock-এ আছে। Stock তালিকা থেকে নির্বাচন করুন।`
      );
    }

    const otherChallanQuery = {
      adminId,
      status: "COMPLETED",
      items: {
        $elemMatch: {
          sourceType: "PURCHASE",
          purchaseId: purchase._id,
          purchaseProductIndex: index,
        },
      },
    };

    if (excludeChalanId) {
      otherChallanQuery._id = {
        $ne: excludeChalanId,
      };
    }

    if (
      await MokamChalan.exists(otherChallanQuery).session(session)
    ) {
      throw new Error(
        "এই Purchase Lot অন্য Challan-এ ব্যবহার করা হয়েছে।"
      );
    }

    const weights = (product.bagWeights || []).map(Number);
    const bags = Number(source.bags);

    if (!validWeights(weights)) {
      throw new Error("Purchase Lot-এর Bag Weight সঠিক নয়।");
    }

    if (bags > weights.length) {
      throw new Error(
        `${product.productName || "Purchase Lot"}-এ সর্বোচ্চ ${weights.length} ব্যাগ আছে।`
      );
    }

    const costSnapshot = getPurchaseCostSnapshot(
      purchase,
      product
    );

    groups.push({
      sourceType: "PURCHASE",
      purchaseId: purchase._id,
      purchaseNumber:
        product.lotNo || purchase.lotNo || "",
      purchaseProductIndex: index,
      productName: product.productName || "",
      farmerName: product.farmerName || "",
      farmerMobile: product.farmerMobile || "",
      sourceLocationId: sourceLocation._id,
      sourceLocationName:
        sourceLocation.locationName || "",
      bagWeights: weights,
      sentWeights: weights.slice(0, bags),
      remainingWeights: weights.slice(bags),
      ...costSnapshot,
    });
  }

  // LOCATION STOCK SOURCES
  for (const source of stockSources) {
    if (
      !mongoose.Types.ObjectId.isValid(source.stockId) ||
      !validBagCount(source.bags)
    ) {
      throw new Error(
        "Location Stock-এর Bag সংখ্যা সঠিক নয়।"
      );
    }

    const stockId = String(source.stockId);

    if (stockIds.has(stockId)) {
      throw new Error(
        "একই Store Stock একাধিকবার নির্বাচন করা হয়েছে।"
      );
    }

    stockIds.add(stockId);

    const stock = await MokamStock.findOne({
      _id: source.stockId,
      adminId,
      status: "AVAILABLE",
    }).session(session);

    if (!stock) {
      throw new Error("নির্বাচিত Store Stock পাওয়া যায়নি।");
    }

    const weights = (stock.bagWeights || []).map(Number);
    const bags = Number(source.bags);

    if (!validWeights(weights)) {
      throw new Error("Store Stock-এর Bag Weight সঠিক নয়।");
    }

    if (bags > weights.length) {
      throw new Error(
        `${stock.productName || "এই Stock"}-এ সর্বোচ্চ ${weights.length} ব্যাগ আছে।`
      );
    }

    const costSnapshot = await getStockCostSnapshot(
      stock,
      adminId,
      session
    );

    groups.push({
      sourceType: "LOCATION",
      stock,
      stockId: stock._id,
      purchaseId: stock.purchaseId || null,
      purchaseNumber: stock.purchaseNumber || "",
      purchaseProductIndex: stock.purchaseProductIndex,
      productName: stock.productName || "",
      farmerName: stock.farmerName || "",
      farmerMobile: stock.farmerMobile || "",
      sourceLocationId: stock.locationId,
      sourceLocationName: stock.locationName || "",
      bagWeights: weights,
      sentWeights: weights.slice(0, bags),
      remainingWeights: weights.slice(bags),
      ...costSnapshot,
    });
  }

  return groups;
};

// ------------------------------------------------------
// BUILD CHALLAN ITEMS
// ------------------------------------------------------

const buildChallanItems = (groups) =>
  groups.map((source) => {
    const bags = source.sentWeights.length;
    const weightKg = sumWeights(source.sentWeights);

    const remainingBags = source.remainingWeights.length;
    const remainingWeightKg = sumWeights(
      source.remainingWeights
    );

    const purchaseRatePerKg = toNumber(
      source.purchaseRatePerKg
    );

    const challanAmount = roundAmount(
      weightKg * purchaseRatePerKg
    );

    const remainingAmount = roundAmount(
      remainingWeightKg * purchaseRatePerKg
    );

    return {
      sourceType: source.sourceType,

      stockId:
        source.sourceType === "LOCATION"
          ? source.stockId
          : null,

      sourceStockSnapshot:
        source.sourceType === "LOCATION"
          ? {
              locationId: source.stock.locationId,
              locationName: source.stock.locationName,
              bagWeights: [...source.stock.bagWeights],
              totalBags: source.stock.totalBags,
              totalWeightKg: source.stock.totalWeightKg,
              status: source.stock.status,

              purchaseProductAmount:
                source.purchaseProductAmount,
              allocatedPurchaseCost:
                source.allocatedPurchaseCost,
              purchaseTotalKg: source.purchaseTotalKg,
              purchaseRatePerKg: source.purchaseRatePerKg,
              remainingAmount: toNumber(
                source.stock.remainingAmount
              ),
            }
          : undefined,

      purchaseId: source.purchaseId,
      purchaseNumber: source.purchaseNumber,
      purchaseProductIndex: source.purchaseProductIndex,
      productName: source.productName,
      farmerName: source.farmerName,
      farmerMobile: source.farmerMobile || "",
      sourceLocationId: source.sourceLocationId,
      
      sourceLocationName: source.sourceLocationName,

      bags,
      bagWeights: source.sentWeights,
      weightKg,

      purchaseProductAmount:
        source.purchaseProductAmount,
      allocatedPurchaseCost:
        source.allocatedPurchaseCost,
      purchaseTotalKg: source.purchaseTotalKg,
      purchaseRatePerKg,

      challanAmount,

      remainingBags,
      remainingWeightKg,
      remainingAmount,
    };
  });

// ------------------------------------------------------
// APPLY SOURCE GROUPS
// ------------------------------------------------------


const applySourceGroups = async ({
  groups,
  adminId,
  challan,
  movementDate,
  session,
  createdBy,
}) => {
  const destinationLocationId = challan.destinationLocationId;
  const destinationLocationName = challan.destinationName;

  for (const source of groups) {
    const sentBags = source.sentWeights.length;
    const sentWeight = sumWeights(source.sentWeights);

    const remainingBags = source.remainingWeights.length;
    const remainingWeight = sumWeights(source.remainingWeights);

    const purchaseRatePerKg = toNumber(
      source.purchaseRatePerKg
    );

    const remainingAmount = roundAmount(
      remainingWeight * purchaseRatePerKg
    );

    // Challan Movement: Source থেকে Destination
    await MokamStockMovement.create(
      [
        {
          adminId,
          movementType: "CHALAN",
          referenceId: challan._id,
          referenceNumber: challan.chalanNumber,
          productName: source.productName,
          purchaseId: source.purchaseId,
          sourceLocationId: source.sourceLocationId,
          sourceLocationName: source.sourceLocationName,
          destinationLocationId,
          destinationLocationName,
          bags: sentBags,
          bagWeights: source.sentWeights,
          weightKg: sentWeight,
          movementDate,
          notes: `Challan ${challan.chalanNumber}`,
          createdBy,
        },
      ],
      { session }
    );

    // PURCHASE অথবা LOCATION — উভয়ের অবশিষ্ট মাল
    // Destination-এ আলাদা Stock Document হবে।
    if (source.sourceType === "LOCATION") {
      // পুরোনো Source Stock সম্পূর্ণ consume করা হলো।
      const oldStock = source.stock;

      oldStock.bagWeights = [];
      oldStock.totalBags = 0;
      oldStock.totalWeightKg = 0;
      oldStock.remainingAmount = 0;
      oldStock.status = "EMPTY";

      await oldStock.save({ session });
    }

    // অবশিষ্ট মাল থাকলেই নতুন Stock তৈরি হবে।
    if (remainingBags > 0) {
      await MokamStock.create(
        [
          {
            adminId,

            purchaseId: source.purchaseId,
            purchaseNumber: source.purchaseNumber || "N/A",
            purchaseProductIndex:
              source.purchaseProductIndex,

            locationId: destinationLocationId,
            locationName: destinationLocationName,

            productName: source.productName,
            farmerName: source.farmerName || "",
            farmerMobile: source.farmerMobile || "",

            sourceChallanId: challan._id,
            parentStockId:
              source.sourceType === "LOCATION"
                ? source.stockId
                : null,

            bagWeights: source.remainingWeights,
            totalBags: remainingBags,
            totalWeightKg: remainingWeight,

            purchaseProductAmount:
              source.purchaseProductAmount,
            allocatedPurchaseCost:
              source.allocatedPurchaseCost,
            purchaseTotalKg: source.purchaseTotalKg,
            purchaseRatePerKg,

            remainingAmount,

            status: "AVAILABLE",
          },
        ],
        { session }
      );
    }
  }
};

// ------------------------------------------------------
// RESTORE CHALLAN STOCK
// ------------------------------------------------------

const restoreChallanStock = async ({
  chalan,
  adminId,
  session,
}) => {
  if (!chalan.items?.length) {
    throw new Error("Challan-এ কোনো Stock item নেই।");
  }

  const stockIds = chalan.items
    .filter(
      (item) =>
        item.sourceType === "LOCATION" && item.stockId
    )
    .map((item) => item.stockId);

  if (stockIds.length) {
    const laterChallan = await MokamChalan.exists({
      adminId,
      _id: { $ne: chalan._id },
      status: "COMPLETED",
      "items.stockId": { $in: stockIds },
    }).session(session);

    if (laterChallan) {
      throw new Error(
        "এই Stock পরবর্তী Challan-এ ব্যবহার হয়েছে। Edit/Delete করা যাবে না।"
      );
    }
  }

  const purchaseIds = [
    ...new Set(
      chalan.items
        .filter((item) => item.purchaseId)
        .map((item) => String(item.purchaseId))
    ),
  ];

  if (purchaseIds.length) {
    const laterMovement = await MokamStockMovement.exists({
      adminId,
      purchaseId: { $in: purchaseIds },
      createdAt: { $gt: chalan.createdAt },
      referenceId: { $ne: chalan._id },
    }).session(session);

    if (laterMovement) {
      throw new Error(
        "এই Purchase Lot-এর পরবর্তী Stock Movement আছে। Edit/Delete বন্ধ রাখা হয়েছে।"
      );
    }
  }

  const tasks = [];

  for (const item of chalan.items) {
    const sentWeights = (item.bagWeights || []).map(Number);

    if (
      sentWeights.length !== Number(item.bags) ||
      !validWeights(sentWeights)
    ) {
      throw new Error(
        "Challan item-এর Bag Weight সঠিক নয়।"
      );
    }

    if (item.sourceType === "PURCHASE") {
      const purchase = await MokamPurchase.findOne({
        _id: item.purchaseId,
        adminId,
      }).session(session);

      if (!purchase) {
        throw new Error("Original Purchase পাওয়া যায়নি।");
      }

      const index = Number(item.purchaseProductIndex);
      const product = purchase.products?.[index];

      if (!product) {
        throw new Error(
          "Original Purchase Product পাওয়া যায়নি।"
        );
      }

      const originalWeights = (
        product.bagWeights || []
      ).map(Number);

      if (
        originalWeights.length < sentWeights.length ||
        !sentWeights.every(
          (weight, i) => weight === originalWeights[i]
        )
      ) {
        throw new Error(
          "Original Purchase-এর Bag Weight পরিবর্তিত হয়েছে।"
        );
      }

      const remainingWeights = originalWeights.slice(
        sentWeights.length
      );

      const stock = await MokamStock.findOne({
        adminId,
        purchaseId: item.purchaseId,
        purchaseProductIndex: index,
      }).session(session);

      if (!stock) {
        throw new Error(
          "Purchase remainder Stock পাওয়া যায়নি।"
        );
      }

      const currentWeights = (
        stock.bagWeights || []
      ).map(Number);

      const expectedLocationId =
        item.sourceLocationId ||
        chalan.destinationLocationId;

      if (
        String(stock.locationId) !==
          String(expectedLocationId) ||
        !sameWeights(currentWeights, remainingWeights)
      ) {
        throw new Error(
          "Purchase remainder Stock পরিবর্তিত হয়েছে। Restore বন্ধ রাখা হয়েছে।"
        );
      }

      tasks.push({
        type: "PURCHASE",
        stockId: stock._id,
      });
    } else if (item.sourceType === "LOCATION") {
      const snapshot = item.sourceStockSnapshot;

      if (!snapshot?.bagWeights) {
        throw new Error(
          "Location Stock Snapshot পাওয়া যায়নি।"
        );
      }

      const originalWeights = snapshot.bagWeights.map(
        Number
      );

      if (
        originalWeights.length < sentWeights.length ||
        !sentWeights.every(
          (weight, i) => weight === originalWeights[i]
        )
      ) {
        throw new Error(
          "Location Stock Snapshot সঠিক নয়।"
        );
      }

      const remainingWeights = originalWeights.slice(
        sentWeights.length
      );

      const stock = await MokamStock.findOne({
        _id: item.stockId,
        adminId,
      }).session(session);

      if (!stock) {
        throw new Error(
          "Original Location Stock পাওয়া যায়নি।"
        );
      }

      const currentWeights = (
        stock.bagWeights || []
      ).map(Number);

      const snapshotLocationId = snapshot.locationId;

      const legacyDestinationMatch =
        String(stock.locationId) ===
        String(chalan.destinationLocationId);

      const expectedLocationMatches =
        snapshotLocationId &&
        String(stock.locationId) ===
          String(snapshotLocationId);

      if (
        (!expectedLocationMatches &&
          !legacyDestinationMatch) ||
        !sameWeights(currentWeights, remainingWeights)
      ) {
        throw new Error(
          "Location Stock পরিবর্তিত হয়েছে। Restore বন্ধ রাখা হয়েছে।"
        );
      }

      tasks.push({
        type: "LOCATION",
        stockId: stock._id,
        snapshot,
      });
    } else {
      throw new Error("Unknown Challan Source Type.");
    }
  }

  for (const task of tasks) {
    if (task.type === "PURCHASE") {
      const result = await MokamStock.deleteOne(
        {
          _id: task.stockId,
          adminId,
        },
        { session }
      );

      if (result.deletedCount !== 1) {
        throw new Error(
          "Purchase remainder Stock Restore করা যায়নি।"
        );
      }
    } else {
      const stock = await MokamStock.findOne({
        _id: task.stockId,
        adminId,
      }).session(session);

      stock.locationId = task.snapshot.locationId;
      stock.locationName = task.snapshot.locationName;
      stock.bagWeights = task.snapshot.bagWeights;
      stock.totalBags = task.snapshot.totalBags;
      stock.totalWeightKg =
        task.snapshot.totalWeightKg;
      stock.status = task.snapshot.status;

      stock.purchaseProductAmount = toNumber(
        task.snapshot.purchaseProductAmount
      );
      stock.allocatedPurchaseCost = toNumber(
        task.snapshot.allocatedPurchaseCost
      );
      stock.purchaseTotalKg = toNumber(
        task.snapshot.purchaseTotalKg
      );
      stock.purchaseRatePerKg = toNumber(
        task.snapshot.purchaseRatePerKg
      );
      stock.remainingAmount = toNumber(
        task.snapshot.remainingAmount
      );

      await stock.save({ session });
    }
  }
};

// ------------------------------------------------------
// SAVE CHALLAN EXPENSE
// ------------------------------------------------------
// ------------------------------------------------------
// RESOLVE CHALLAN MASTER INVOICE
// ------------------------------------------------------

const resolveChallanMasterInvoice = async ({
  adminId,
  groups,
  session,
  excludeChalanId = null,
}) => {
  const purchaseIds = [
    ...new Set(
      groups
        .filter((item) => item.purchaseId)
        .map((item) => String(item.purchaseId))
    ),
  ];

  if (!purchaseIds.length) {
    return {
      masterInvoiceId: null,
      masterInvoiceNumber: "",
    };
  }

  const validPurchaseIds = purchaseIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const purchases = await MokamPurchase.find({
    adminId,
    _id: { $in: validPurchaseIds },
  })
    .select("masterInvoiceId")
    .session(session)
    .lean();

  if (purchases.length !== validPurchaseIds.length) {
    throw new Error("Challan-এর Purchase Source পাওয়া যায়নি।");
  }

  const masterInvoiceIds = [
    ...new Set(
      purchases
        .filter((item) => item.masterInvoiceId)
        .map((item) => String(item.masterInvoiceId))
    ),
  ];

  if (masterInvoiceIds.length > 1) {
    throw new Error(
      "একটি Challan-এর সব Purchase একই Master Invoice-এর হতে হবে।"
    );
  }

  if (!masterInvoiceIds.length) {
    return {
      masterInvoiceId: null,
      masterInvoiceNumber: "",
    };
  }

  const masterInvoiceObjectId =
    new mongoose.Types.ObjectId(masterInvoiceIds[0]);

  const masterInvoice = await MokamMasterInvoice.findOne({
    _id: masterInvoiceObjectId,
    adminId,
  })
    .select("invoiceNumber")
    .session(session);

  if (!masterInvoice) {
    throw new Error("Master Invoice পাওয়া যায়নি।");
  }

  const duplicateQuery = {
    adminId,
    masterInvoiceId: masterInvoice._id,
    status: "COMPLETED",
  };

  if (excludeChalanId) {
    duplicateQuery._id = { $ne: excludeChalanId };
  }

  const existingChallan = await MokamChalan.exists(
    duplicateQuery
  ).session(session);

  if (existingChallan) {
    throw new Error(
      `Master Invoice ${masterInvoice.invoiceNumber}-এর Challan ইতিমধ্যে তৈরি হয়েছে।`
    );
  }

  return {
    masterInvoiceId: masterInvoice._id,
    masterInvoiceNumber: masterInvoice.invoiceNumber || "",
  };
};

const saveChallanExpense = async ({
  adminId,
  challan,
  costs,
  movementDate,
  notes,
  session,
  createdBy,
}) => {
  // ------------------------------------------
  // MASTER INVOICE RESOLVE
  // ------------------------------------------
  // MASTER INVOICE RESOLVE
  // ------------------------------------------

  const purchaseIds = [
    ...new Set(
      (challan.items || [])
        .filter((item) => item.purchaseId)
        .map((item) => String(item.purchaseId))
    ),
  ];

  const validPurchaseIds = purchaseIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const purchases = validPurchaseIds.length
    ? await MokamPurchase.find({
        _id: { $in: validPurchaseIds },
        adminId,
      })
        .select("masterInvoiceId")
        .session(session)
    : [];

  const masterInvoiceIds = [
    ...new Set(
      purchases
        .filter((purchase) => purchase.masterInvoiceId)
        .map((purchase) => String(purchase.masterInvoiceId))
    ),
  ];

  if (masterInvoiceIds.length > 1) {
    throw new Error(
      "একটি Challan-এর সব Purchase একই Master Invoice-এর হতে হবে।"
    );
  }

  const masterInvoiceId =
    masterInvoiceIds.length === 1
      ? new mongoose.Types.ObjectId(masterInvoiceIds[0])
      : null;

  const masterInvoice = masterInvoiceId
    ? await MokamMasterInvoice.findOne({
        _id: masterInvoiceId,
        adminId,
      })
        .select("invoiceNumber")
        .session(session)
    : null;

  if (masterInvoiceId && !masterInvoice) {
    throw new Error("এই Challan-এর Master Invoice পাওয়া যায়নি।");
  }

  const masterInvoiceNumber =
    masterInvoice?.invoiceNumber || "";
  // ------------------------------------------
  // INDIVIDUAL COST ITEMS
  // ------------------------------------------

  const expenseItems = [];

  const addExpense = (key, title, amount) => {
    const value = roundAmount(amount);

    if (value > 0) {
      expenseItems.push({
        key,
        title,
        amount: value,
      });
    }
  };

  addExpense("TRANSPORT", "Transport Cost", costs.transport);
  addExpense("COMMISSION", "Commission Cost", costs.commission);
  addExpense("LABOUR", "Labour Cost", costs.labour);

  (costs.otherCosts || []).forEach((item, index) => {
    addExpense(
      `OTHER-${index + 1}`,
      item.description || "Other Cost",
      item.amount
    );
  });

  // ------------------------------------------
  // OLD TRANSACTIONS VOID
  // ------------------------------------------

  const oldTransactions = await MokamAccountTransaction.find({
    adminId,
    challanId: challan._id,
    transactionType: "CHALLAN_EXPENSE",
  }).session(session);

  // আগের একসাথে থাকা Transaction-টি আর Active থাকবে না।
  for (const old of oldTransactions) {
    old.isVoided = true;
    old.voidedAt = new Date();
    old.voidReason = "Replaced by individual Challan expenses";
    await old.save({ session });
  }

  // ------------------------------------------
  // CREATE / UPDATE INDIVIDUAL TRANSACTIONS
  // ------------------------------------------

  for (const expense of expenseItems) {
    const transactionNumber =
      `MA-CH-${challan._id}-${expense.key}`;

    let transaction = await MokamAccountTransaction.findOne({
      adminId,
      transactionNumber,
    }).session(session);

    const transactionData = {
      adminId,
      masterInvoiceId,
      masterInvoiceNumber,

      referenceId: masterInvoiceId
        ? String(masterInvoiceId)
        : String(challan._id),

      invoiceNumber: masterInvoiceNumber,

      transactionNumber,
      transactionType: "CHALLAN_EXPENSE",
      transactionDate: movementDate,
      amount: expense.amount,
      paymentMethod: "",

      challanId: challan._id,
      challanNumber: challan.chalanNumber,

      description:
        `${expense.title} - ${challan.chalanNumber}`,

      notes: expense.title,

      createdBy,
      isVoided: false,
      voidedAt: null,
      voidReason: "",
    };

    if (transaction) {
      Object.assign(transaction, transactionData);
      await transaction.save({ session });
    } else {
      await MokamAccountTransaction.create(
        [transactionData],
        { session }
      );
    }
  }
};



// ------------------------------------------------------
// CHALLAN TOTALS
// ------------------------------------------------------

const getChallanTotals = (items = []) => ({
  totalBags: items.reduce(
    (sum, item) => sum + toNumber(item.bags),
    0
  ),

  totalWeightKg: roundAmount(
    items.reduce(
      (sum, item) => sum + toNumber(item.weightKg),
      0
    )
  ),

  totalChallanAmount: roundAmount(
    items.reduce(
      (sum, item) => sum + toNumber(item.challanAmount),
      0
    )
  ),

  totalRemainingBags: items.reduce(
    (sum, item) => sum + toNumber(item.remainingBags),
    0
  ),

  totalRemainingWeightKg: roundAmount(
    items.reduce(
      (sum, item) =>
        sum + toNumber(item.remainingWeightKg),
      0
    )
  ),

  totalRemainingAmount: roundAmount(
    items.reduce(
      (sum, item) => sum + toNumber(item.remainingAmount),
      0
    )
  ),
});

// ------------------------------------------------------
// GET AVAILABLE SOURCES
// ------------------------------------------------------

const getAvailableSources = async (req, res) => {
  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    const [purchases, stocks] = await Promise.all([
      MokamPurchase.find({ adminId })
        .sort({ createdAt: -1 })
        .lean(),

      MokamStock.find({
        adminId,
        status: "AVAILABLE",
        totalBags: { $gt: 0 },
      })
        .sort({ createdAt: 1 })
        .lean(),
    ]);

    const allStocks = await MokamStock.find({ adminId })
      .select("purchaseId purchaseProductIndex")
      .lean();

    const stockLotKeys = new Set(
      allStocks.map(
        (stock) =>
          `${stock.purchaseId}_${stock.purchaseProductIndex}`
      )
    );

    const oldChalans = await MokamChalan.find({
      adminId,
      status: "COMPLETED",
      "items.sourceType": "PURCHASE",
    })
      .select("items.purchaseId items.purchaseProductIndex")
      .lean();

    const oldChallanKeys = new Set();

    oldChalans.forEach((challan) => {
      (challan.items || []).forEach((item) => {
        if (
          item.purchaseId &&
          item.purchaseProductIndex !== null &&
          item.purchaseProductIndex !== undefined
        ) {
          oldChallanKeys.add(
            `${item.purchaseId}_${item.purchaseProductIndex}`
          );
        }
      });
    });

    const purchaseLots = [];

    purchases.forEach((purchase) => {
      (purchase.products || []).forEach(
        (product, index) => {
          const key = `${purchase._id}_${index}`;

          if (
            stockLotKeys.has(key) ||
            oldChallanKeys.has(key)
          ) {
            return;
          }

          const bagWeights = (
            product.bagWeights || []
          ).map(Number);

          if (!validWeights(bagWeights)) return;

          const costSnapshot = getPurchaseCostSnapshot(
            purchase,
            product
          );

          purchaseLots.push({
            sourceType: "PURCHASE",
            purchaseId: purchase._id,
            purchaseNumber:
              product.lotNo || purchase.lotNo || "",
            purchaseProductIndex: index,
            purchaseDate: purchase.purchaseDate,
            masterInvoiceId:
              purchase.masterInvoiceId || "",
            lotNo: purchase.lotNo || "",
            supplierName: purchase.supplierName || "",
            mokamName: purchase.mokamName || "",
            productName: product.productName || "",
            farmerName: product.farmerName || "",
            farmerAddress: product.farmerAddress || "",
            farmerMobile: product.farmerMobile || "",
            bags: bagWeights.length,
            bagWeights,
            weightKg: sumWeights(bagWeights),
            ratePerMon: product.ratePerMon || 0,
            amount: product.amount || 0,
            ...costSnapshot,
            remainingAmount: roundAmount(
              sumWeights(bagWeights) *
                costSnapshot.purchaseRatePerKg
            ),
          });
        }
      );
    });

    const availableStocks = stocks
      .filter((stock) =>
        validWeights(stock.bagWeights || [])
      )
      .map((stock) => {
        const purchase = purchases.find(
          (item) =>
            String(item._id) === String(stock.purchaseId)
        );

        const product =
          purchase?.products?.[
            Number(stock.purchaseProductIndex)
          ];

        const costSnapshot =
          toNumber(stock.purchaseRatePerKg) > 0
            ? {
                purchaseProductAmount: toNumber(
                  stock.purchaseProductAmount
                ),
                allocatedPurchaseCost: toNumber(
                  stock.allocatedPurchaseCost
                ),
                purchaseTotalKg: toNumber(
                  stock.purchaseTotalKg
                ),
                purchaseRatePerKg: toNumber(
                  stock.purchaseRatePerKg
                ),
              }
            : purchase && product
              ? getPurchaseCostSnapshot(
                  purchase,
                  product
                )
              : {
                  purchaseProductAmount: 0,
                  allocatedPurchaseCost: 0,
                  purchaseTotalKg: 0,
                  purchaseRatePerKg: 0,
                };

        return {
          sourceType: "LOCATION",
          stockId: stock._id,
          purchaseId: stock.purchaseId,
          purchaseNumber: stock.purchaseNumber || "",
          purchaseProductIndex:
            stock.purchaseProductIndex,
          locationId: stock.locationId,
          locationName: stock.locationName,
          productName: stock.productName,
          farmerName: stock.farmerName || "",
          farmerMobile: stock.farmerMobile || "",
          bags: stock.bagWeights.length,
          bagWeights: stock.bagWeights,
          weightKg: sumWeights(stock.bagWeights),
          ...costSnapshot,
          remainingAmount: roundAmount(
            sumWeights(stock.bagWeights) *
              costSnapshot.purchaseRatePerKg
          ),
        };
      });

    return res.json({
      success: true,
      purchaseLots,
      stocks: availableStocks,
    });
  } catch (error) {
    console.error("Get Challan Sources Error:", error);

    return res.status(500).json({
      success: false,
      message:
        error.message || "Challan Source লোড করা যায়নি।",
    });
  }
};

router.get("/sources", getAvailableSources);
router.get("/purchase-ready", getAvailableSources);

// ------------------------------------------------------
// GET CHALLAN HISTORY
// ------------------------------------------------------


router.get("/", async (req, res) => {
  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    // LOAD CHALLANS
    const challans = await MokamChalan.find({ adminId })
      .sort({ chalanDate: -1, createdAt: -1 })
      .lean();

    // PURCHASE IDS
    const purchaseIds = [
      ...new Set(
        challans.flatMap((challan) =>
          (challan.items || [])
            .filter((item) => item.purchaseId)
            .map((item) => String(item.purchaseId))
        )
      ),
    ];

    const validPurchaseIds = purchaseIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    // LOAD PURCHASES
    const purchases = validPurchaseIds.length
      ? await MokamPurchase.find({
          adminId,
          _id: { $in: validPurchaseIds },
        })
          .select("masterInvoiceId products")
          .lean()
      : [];

    const purchaseMap = new Map(
      purchases.map((purchase) => [
        String(purchase._id),
        purchase,
      ])
    );

    // MASTER INVOICE IDS
    const masterInvoiceIds = [
      ...new Set(
        purchases
          .filter((purchase) => purchase.masterInvoiceId)
          .map((purchase) => String(purchase.masterInvoiceId))
      ),
    ];

    const validMasterInvoiceIds = masterInvoiceIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    // LOAD MASTER INVOICES
    const masterInvoices = validMasterInvoiceIds.length
      ? await MokamMasterInvoice.find({
          adminId,
          _id: { $in: validMasterInvoiceIds },
        })
          .select("invoiceNumber")
          .lean()
      : [];

    const masterInvoiceMap = new Map(
      masterInvoices.map((invoice) => [
        String(invoice._id),
        invoice.invoiceNumber || "",
      ])
    );

    console.log("CHALLAN DEBUG:", {
      purchaseIds,
      foundPurchases: purchases.length,
      masterInvoiceIds,
      foundMasterInvoices: masterInvoices.length,
      invoiceNumbers: masterInvoices.map(
        (invoice) => invoice.invoiceNumber
      ),
    });

    // BUILD HISTORY
    const result = challans.map((challan) => {
      let productAmount = 0;

      const challanMasterInvoiceIds = [
        ...new Set(
          (challan.items || [])
            .map((item) => {
              if (!item.purchaseId) return null;

              const purchase = purchaseMap.get(
                String(item.purchaseId)
              );

              return purchase?.masterInvoiceId
                ? String(purchase.masterInvoiceId)
                : null;
            })
            .filter(Boolean)
        ),
      ];

      let resolvedMasterInvoiceId =
        challan.masterInvoiceId
          ? String(challan.masterInvoiceId)
          : null;

      let resolvedMasterInvoiceNumber =
        challan.masterInvoiceNumber || "";

      // OLD CHALLAN FALLBACK
      if (
        !resolvedMasterInvoiceId &&
        challanMasterInvoiceIds.length === 1
      ) {
        resolvedMasterInvoiceId =
          challanMasterInvoiceIds[0];
      }

      if (
        !resolvedMasterInvoiceNumber &&
        challanMasterInvoiceIds.length === 1
      ) {
        resolvedMasterInvoiceNumber =
          masterInvoiceMap.get(
            challanMasterInvoiceIds[0]
          ) || "";
      }

      // BUILD ITEMS
      const items = (challan.items || []).map((item) => {
        let itemAmount = toNumber(item.challanAmount);

        let purchaseRatePerKg = toNumber(
          item.purchaseRatePerKg
        );

        let purchaseProductAmount = toNumber(
          item.purchaseProductAmount
        );

        let allocatedPurchaseCost = toNumber(
          item.allocatedPurchaseCost
        );

        let purchaseTotalKg = toNumber(
          item.purchaseTotalKg
        );

        // OLD CHALLAN AMOUNT FALLBACK
        if (
          item.challanAmount === undefined ||
          item.challanAmount === null
        ) {
          const purchase = item.purchaseId
            ? purchaseMap.get(String(item.purchaseId))
            : null;

          const product =
            purchase?.products?.[
              Number(item.purchaseProductIndex)
            ];

          if (purchase && product) {
            const snapshot = getPurchaseCostSnapshot(
              purchase,
              product
            );

            purchaseRatePerKg =
              snapshot.purchaseRatePerKg;

            purchaseProductAmount =
              snapshot.purchaseProductAmount;

            allocatedPurchaseCost =
              snapshot.allocatedPurchaseCost;

            purchaseTotalKg =
              snapshot.purchaseTotalKg;

            itemAmount = roundAmount(
              toNumber(item.weightKg) *
                purchaseRatePerKg
            );
          } else {
            itemAmount = 0;
          }
        }

        productAmount += itemAmount;

        return {
          ...item,
          purchaseRatePerKg,
          purchaseProductAmount,
          allocatedPurchaseCost,
          purchaseTotalKg,
          challanAmount: itemAmount,
          productAmount: itemAmount,
        };
      });

      // TOTALS
      const totalCost = toNumber(
        challan.totalOtherCost
      );

      return {
        ...challan,

        masterInvoiceId: resolvedMasterInvoiceId,
        masterInvoiceNumber:
          resolvedMasterInvoiceNumber,

        items,

        productAmount: roundAmount(productAmount),
        totalCost,

        totalAmount: roundAmount(
          productAmount + totalCost
        ),

        totalChallanAmount: roundAmount(
          challan.totalChallanAmount ??
            productAmount
        ),

        totalRemainingBags: toNumber(
          challan.totalRemainingBags
        ),

        totalRemainingWeightKg: toNumber(
          challan.totalRemainingWeightKg
        ),

        totalRemainingAmount: toNumber(
          challan.totalRemainingAmount
        ),
      };
    });

    return res.status(200).json({
      success: true,
      challans: result,
    });
  } catch (error) {
    console.error(
      "Challan History Load Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        error.message || "Challan History লোড করা যায়নি।",
    });
  }
});


// ------------------------------------------------------
// POST CREATE CHALLAN
// ------------------------------------------------------

router.post("/create", async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    const {
      locationId,
      purchaseSources = [],
      stockSources = [],
      chalanDate,
      vehicleNumber,
      driverName,
      driverMobile,
      notes,
    } = req.body;

    const movementDate = getMovementDate(chalanDate);
    const costs = normalizeCosts(req.body);

    let createdChallan;

    await session.withTransaction(async () => {
      const destination = await getDestination(
        locationId,
        adminId,
        session
      );

      const groups = await buildSourceGroups({
        adminId,
        purchaseSources,
        stockSources,
        session,
      });
console.log(
  "CHALLAN PURCHASE GROUPS:",
  groups.map((item) => ({
    purchaseId: item.purchaseId,
    productName: item.productName,
  }))
);

const masterInvoiceData =
  await resolveChallanMasterInvoice({
    adminId,
    groups,
    session,
  });
      const items = buildChallanItems(groups);
      const totals = getChallanTotals(items);

      const chalanNumber =
        await generateChalanNumber(adminId);

      const [challan] = await MokamChalan.create(
        [
          {
            adminId,
            masterInvoiceId: masterInvoiceData.masterInvoiceId,
masterInvoiceNumber: masterInvoiceData.masterInvoiceNumber,
            chalanNumber,
            chalanDate: movementDate,

            destinationType: "OWN_LOCATION",
            destinationLocationId: destination._id,
            destinationName: destination.locationName,
            destinationAddress:
              destination.address || "",
            destinationMobile:
              destination.mobile || "",

            vehicleNumber: vehicleNumber || "",
            driverName: driverName || "",
            driverMobile: driverMobile || "",

            items,

            totalBags: totals.totalBags,
            totalWeightKg: totals.totalWeightKg,

            totalChallanAmount:
              totals.totalChallanAmount,

            totalRemainingBags:
              totals.totalRemainingBags,

            totalRemainingWeightKg:
              totals.totalRemainingWeightKg,

            totalRemainingAmount:
              totals.totalRemainingAmount,

            transportCost: costs.transport,
            commission: costs.commission,
            labour: costs.labour,
            previousCash: costs.previousCash,
            otherCosts: costs.otherCosts,
            totalOtherCost: costs.totalOtherCost,

            notes: notes || "",
            status: "COMPLETED",
            createdBy: getCreatedBy(req),
          },
        ],
        { session }
      );

      await applySourceGroups({
        groups,
        adminId,
        challan,
        movementDate,
        session,
        createdBy: getCreatedBy(req),
      });

    await saveChallanExpense({
  adminId,
  challan,
  costs,
  movementDate,
  notes,
  session,
  createdBy: getCreatedBy(req),
});

      createdChallan = challan;
    });

    return res.status(201).json({
      success: true,
      message: "Challan সফলভাবে তৈরি হয়েছে।",
      challan: createdChallan,
    });
  } catch (error) {
    console.error("Create Challan Error:", error);

    return res.status(400).json({
      success: false,
      message:
        error.message || "Challan তৈরি করা যায়নি।",
    });
  } finally {
    await session.endSession();
  }
});

// ------------------------------------------------------
// DELETE CHALLAN
// ------------------------------------------------------

router.delete("/:chalanId", async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const adminId = getAdminId(req);
    const { chalanId } = req.params;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(chalanId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Challan ID.",
      });
    }

    let deletedNumber = "";

    await session.withTransaction(async () => {
      const challan = await MokamChalan.findOne({
        _id: chalanId,
        adminId,
        status: "COMPLETED",
      }).session(session);

      if (!challan) {
        throw new Error(
          "Completed Challan পাওয়া যায়নি।"
        );
      }

      await restoreChallanStock({
        chalan: challan,
        adminId,
        session,
      });

      await MokamStockMovement.deleteMany(
        {
          adminId,
          referenceId: challan._id,
        },
        { session }
      );

      await MokamAccountTransaction.updateMany(
        {
          adminId,
          challanId: challan._id,
          transactionType: "CHALLAN_EXPENSE",
        },
        {
          $set: {
            isVoided: true,
            voidedAt: new Date(),
            voidReason: "Challan deleted",
          },
        },
        { session }
      );

      deletedNumber = challan.chalanNumber;

      await MokamChalan.deleteOne(
        {
          _id: challan._id,
          adminId,
        },
        { session }
      );
    });

    return res.status(200).json({
      success: true,
      message: `Challan ${deletedNumber} deleted and stock restored successfully.`,
    });
  } catch (error) {
    console.error("Delete Challan Error:", error);

    return res.status(400).json({
      success: false,
      message:
        error.message || "Could not delete Challan.",
    });
  } finally {
    await session.endSession();
  }
});

// ------------------------------------------------------
// PUT EDIT CHALLAN
// ------------------------------------------------------

router.put("/:chalanId", async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const adminId = getAdminId(req);
    const { chalanId } = req.params;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication পাওয়া যায়নি।",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(chalanId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Challan ID.",
      });
    }

    const {
      locationId,
      purchaseSources = [],
      stockSources = [],
      chalanDate,
      vehicleNumber,
      driverName,
      driverMobile,
      notes,
    } = req.body;

    const movementDate = getMovementDate(chalanDate);
    const costs = normalizeCosts(req.body);

    let updatedChallan;

    await session.withTransaction(async () => {
      const challan = await MokamChalan.findOne({
        _id: chalanId,
        adminId,
        status: "COMPLETED",
      }).session(session);

      if (!challan) {
        throw new Error(
          "Completed Challan পাওয়া যায়নি।"
        );
      }

      // পুরোনো Stock Restore
      await restoreChallanStock({
        chalan: challan,
        adminId,
        session,
      });

      const destination = await getDestination(
        locationId,
        adminId,
        session
      );

      // নতুন Source যাচাই
      const groups = await buildSourceGroups({
        adminId,
        purchaseSources,
        stockSources,
        session,
        excludeChalanId: challan._id,
      });
const masterInvoiceData =
  await resolveChallanMasterInvoice({
    adminId,
    groups,
    session,
    excludeChalanId: challan._id,
  });

      const items = buildChallanItems(groups);
      const totals = getChallanTotals(items);

      await MokamStockMovement.deleteMany(
        {
          adminId,
          referenceId: challan._id,
        },
        { session }
      );

      challan.chalanDate = movementDate;

      challan.destinationType = "OWN_LOCATION";
      challan.destinationLocationId = destination._id;
      challan.destinationName = destination.locationName;
      challan.destinationAddress =
        destination.address || "";
      challan.destinationMobile =
        destination.mobile || "";

      challan.vehicleNumber = vehicleNumber || "";
      challan.driverName = driverName || "";
      challan.driverMobile = driverMobile || "";
challan.masterInvoiceId =
  masterInvoiceData.masterInvoiceId;

challan.masterInvoiceNumber =
  masterInvoiceData.masterInvoiceNumber;
      challan.items = items;

      challan.totalBags = totals.totalBags;
      challan.totalWeightKg = totals.totalWeightKg;

      challan.totalChallanAmount =
        totals.totalChallanAmount;

      challan.totalRemainingBags =
        totals.totalRemainingBags;

      challan.totalRemainingWeightKg =
        totals.totalRemainingWeightKg;

      challan.totalRemainingAmount =
        totals.totalRemainingAmount;

      challan.transportCost = costs.transport;
      challan.commission = costs.commission;
      challan.labour = costs.labour;
      challan.previousCash = costs.previousCash;
      challan.otherCosts = costs.otherCosts;
      challan.totalOtherCost = costs.totalOtherCost;

      challan.notes = notes || "";

      await challan.save({ session });

      await applySourceGroups({
        groups,
        adminId,
        challan,
        movementDate,
        session,
        createdBy: getCreatedBy(req),
      });

     await saveChallanExpense({
  adminId,
  challan,
  costs,
  movementDate,
  notes,
  session,
  createdBy: getCreatedBy(req),
});

      updatedChallan = challan;
    });

    return res.status(200).json({
      success: true,
      message:
        "Challan updated and Stock recalculated successfully.",
      challan: updatedChallan,
    });
  } catch (error) {
    console.error("Edit Challan Error:", error);

    return res.status(400).json({
      success: false,
      message:
        error.message || "Could not update Challan.",
    });
  } finally {
    await session.endSession();
  }
});

export default router;
