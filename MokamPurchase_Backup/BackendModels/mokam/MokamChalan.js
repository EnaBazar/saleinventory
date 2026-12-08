import mongoose from "mongoose";

const chalanItemSchema = new mongoose.Schema(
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
    transportCost: {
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

mokamChalanSchema.index({ chalanDate: -1 });
mokamChalanSchema.index({ "items.purchaseId": 1 });
mokamChalanSchema.index({ "items.productName": 1 });

const MokamChalan = mongoose.model("MokamChalan", mokamChalanSchema);

export default MokamChalan;
