
import mongoose from "mongoose";

const chalanItemSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      enum: ["PURCHASE", "LOCATION"],
      required: true,
    },
    stockId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamStock",
      default: null,
    },
    sourceStockSnapshot: {
      locationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MokamLocation",
        default: null,
      },
      locationName: { type: String, default: "" },
      bagWeights: { type: [Number], default: [] },
      totalBags: { type: Number, default: 0 },
      totalWeightKg: { type: Number, default: 0 },
      status: {
        type: String,
        enum: ["AVAILABLE", "EMPTY"],
        default: "AVAILABLE",
      },
    },
    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamPurchase",
      default: null,
    },
    purchaseNumber: {
      type: String,
      default: "",
      trim: true,
    },
    purchaseProductIndex: {
      type: Number,
      default: null,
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
    sourceLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamLocation",
      default: null,
    },
    sourceLocationName: {
      type: String,
      default: "",
      trim: true,
    },

    // Challan Bags and Weight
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

    // Purchase Cost and Rate Snapshot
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

    // Challan Amount
    challanAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Remaining Stock Snapshot
    remainingBags: {
      type: Number,
      min: 0,
      default: 0,
    },
    remainingWeightKg: {
      type: Number,
      min: 0,
      default: 0,
    },
    remainingAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { _id: true }
);

const chalanExpenseSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true }
);

const mokamChalanSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },
        masterInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamMasterInvoice",
      default: null,
      index: true,
    },
    masterInvoiceNumber: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },
    
    chalanNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    chalanDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    destinationType: {
      type: String,
      enum: ["OWN_LOCATION", "EXTERNAL"],
      required: true,
    },
    destinationLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamLocation",
      default: null,
    },
    destinationName: {
      type: String,
      required: true,
      trim: true,
    },
    destinationAddress: {
      type: String,
      default: "",
      trim: true,
    },
    destinationMobile: {
      type: String,
      default: "",
      trim: true,
    },
    vehicleNumber: {
      type: String,
      default: "",
      trim: true,
    },
    driverName: {
      type: String,
      default: "",
      trim: true,
    },
    driverMobile: {
      type: String,
      default: "",
      trim: true,
    },
    items: {
      type: [chalanItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one Chalan item is required.",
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

    // Challan Product Amount Totals
    totalChallanAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalRemainingBags: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalRemainingWeightKg: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalRemainingAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    transportCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    commission: {
      type: Number,
      min: 0,
      default: 0,
    },
    labour: {
      type: Number,
      min: 0,
      default: 0,
    },
    previousCash: {
      type: Number,
      min: 0,
      default: 0,
    },
    otherCosts: {
      type: [chalanExpenseSchema],
      default: [],
    },
    totalOtherCost: {
      type: Number,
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
mokamChalanSchema.index({
  adminId: 1,
  masterInvoiceId: 1,
  chalanDate: -1,
});
mokamChalanSchema.index({ adminId: 1, chalanDate: -1 });
mokamChalanSchema.index({ adminId: 1, "items.purchaseId": 1 });
mokamChalanSchema.index({ adminId: 1, "items.productName": 1 });
mokamChalanSchema.index({ adminId: 1, "items.stockId": 1 });

const MokamChalan = mongoose.model("MokamChalan", mokamChalanSchema);

export default MokamChalan;
