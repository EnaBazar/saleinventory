import mongoose from "mongoose";

const transferItemSchema = new mongoose.Schema(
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
    bags: {
      type: Number,
      required: true,
      min: 1,
    },
    bagWeights: {
      type: [Number],
      required: true,
      validate: {
        validator: function (weights) {
          return (
            weights.length === this.bags &&
            weights.every((weight) => Number.isFinite(weight) && weight > 0)
          );
        },
        message: "Bag count and individual bag weights do not match.",
      },
    },
    weightKg: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true }
);

const mokamStockTransferSchema = new mongoose.Schema(
  {
    transferNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    transferDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    sourceLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamLocation",
      required: true,
    },
    sourceLocationName: {
      type: String,
      required: true,
      trim: true,
    },
    destinationLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamLocation",
      required: true,
    },
    destinationLocationName: {
      type: String,
      required: true,
      trim: true,
    },
    items: {
      type: [transferItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one transfer item is required.",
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
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["COMPLETED", "CANCELLED"],
      default: "COMPLETED",
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: "",
      trim: true,
    },
    createdBy: {
      adminId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Admin",
        default: null,
      },
      adminName: {
        type: String,
        default: "",
      },
      adminUsername: {
        type: String,
        default: "",
      },
    },
  },
  { timestamps: true }
);

mokamStockTransferSchema.index({ transferDate: -1 });
mokamStockTransferSchema.index({ sourceLocationId:  1, transferDate: -1 });
mokamStockTransferSchema.index({
  destinationLocationId: 1,
  transferDate: -1,
});

const MokamStockTransfer = mongoose.model(
  "MokamStockTransfer",
  mokamStockTransferSchema
);

export default MokamStockTransfer;
