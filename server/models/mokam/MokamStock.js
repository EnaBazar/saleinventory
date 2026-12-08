
import mongoose from "mongoose";

const mokamStockSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },
    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamPurchase",
      required: true,
    },
    purchaseNumber: {
      type: String,
      required: true,
      trim: true,
    },
    purchaseProductIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    sourceChallanId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "MokamChalan",
  default: null,
},
parentStockId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "MokamStock",
  default: null,
},
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamLocation",
      required: true,
    },
    locationName: {
      type: String,
      required: true,
      trim: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    farmerName: {
      type: String,
      default: "",
      trim: true,
    },
    farmerMobile: {
      type: String,
      default: "",
      trim: true,
    },

    // Original Purchase Amount and Cost
    purchaseProductAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    allocatedPurchaseCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    purchaseTotalKg: {
      type: Number,
      min: 0,
      default: 0,
    },
    purchaseRatePerKg: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Remaining Stock Amount
    remainingAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    bagWeights: {
      type: [Number],
      default: [],
      validate: {
        validator: function (weights) {
          return weights.every(
            (weight) => Number.isFinite(weight) && weight > 0
          );
        },
        message: "Every bag weight must be greater than zero.",
      },
    },
    totalBags: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalWeightKg: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ["AVAILABLE", "EMPTY"],
      default: "AVAILABLE",
    },
  },
  { timestamps: true }
);

mokamStockSchema.index({
  adminId: 1,
  purchaseId: 1,
  purchaseProductIndex: 1,
  locationId: 1,
});

mokamStockSchema.index({
  adminId: 1,
  locationId: 1,
  productName: 1,
});

const MokamStock = mongoose.model("MokamStock", mokamStockSchema);

export default MokamStock;
