import mongoose from "mongoose";

const mokamStockSchema = new mongoose.Schema(
  {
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
  purchaseId: 1,
  purchaseProductIndex: 1,
  locationId: 1,
});

mokamStockSchema.index({
  locationId: 1,
  productName: 1,
});

const MokamStock = mongoose.model("MokamStock", mokamStockSchema);

export default MokamStock;
