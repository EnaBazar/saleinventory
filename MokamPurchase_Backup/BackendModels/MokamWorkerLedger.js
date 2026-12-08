import mongoose from "mongoose";

const mokamWorkerLedgerSchema = new mongoose.Schema(
  {
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamWorker",
      required: true,
    },
    transactionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    transactionType: {
      type: String,
      enum: [
        "ADVANCE",
        "EXPENSE",
        "PERSONAL_EXPENSE",
        "REIMBURSEMENT",
        "ADJUSTMENT",
      ],
      required: true,
    },
    expenseCategory: {
      type: String,
      enum: [
        "PURCHASE_AMOUNT",
        "TRANSPORT",
        "LOADING",
        "UNLOADING",
        "COLD_STORAGE_RENT",
        "OTHER",
        "",
      ],
      default: "",
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    paymentMethod: {
      type: String,
      enum: ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "OTHER", ""],
      default: "",
    },
    transactionReference: {
      type: String,
      default: "",
      trim: true,
    },
    referenceType: {
      type: String,
      enum: ["PURCHASE", "CHALAN", "OTHER", ""],
      default: "",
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
    description: {
      type: String,
      default: "",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    isVoided: {
      type: Boolean,
      default: false,
    },
    voidedAt: {
      type: Date,
      default: null,
    },
    voidReason: {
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

mokamWorkerLedgerSchema.index({ workerId: 1, transactionDate: -1 });
mokamWorkerLedgerSchema.index({ referenceType: 1, referenceId: 1 });

const MokamWorkerLedger = mongoose.model(
  "MokamWorkerLedger",
  mokamWorkerLedgerSchema
);

export default MokamWorkerLedger;
