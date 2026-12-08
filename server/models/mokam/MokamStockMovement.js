
import mongoose from "mongoose";

const mokamStockMovementSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },
    movementType: {
      type: String,
      enum: ["PURCHASE", "CHALAN", "TRANSFER", "ADJUSTMENT"],
      required: true,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    referenceNumber: {
      type: String,
      default: "",
      trim: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamPurchase",
      default: null,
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
    destinationLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamLocation",
      default: null,
    },
    destinationLocationName: {
      type: String,
      default: "",
      trim: true,
    },
    bags: {
      type: Number,
      required: true,
      min: 0,
    },
    bagWeights: {
      type: [Number],
      default: [],
    },
    weightKg: {
      type: Number,
      required: true,
      min: 0,
    },
    movementDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    notes: {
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

mokamStockMovementSchema.index({ adminId: 1, movementDate: -1 });
mokamStockMovementSchema.index({ adminId: 1, referenceNumber: 1 });
mokamStockMovementSchema.index({
  adminId: 1,
  sourceLocationId: 1,
  movementDate: -1,
});
mokamStockMovementSchema.index({
  adminId: 1,
  destinationLocationId: 1,
  movementDate: -1,
});

const MokamStockMovement = mongoose.model(
  "MokamStockMovement",
  mokamStockMovementSchema
);

export default MokamStockMovement;
