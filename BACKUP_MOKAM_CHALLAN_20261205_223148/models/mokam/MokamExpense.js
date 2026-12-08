import mongoose from "mongoose";

const mokamExpenseSchema = new mongoose.Schema(
  {
    expenseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    expenseDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    category: {
      type: String,
      enum: [
        "TRANSPORT",
        "LOADING",
        "UNLOADING",
        "COLD_STORAGE_RENT",
        "LABOUR",
        "OFFICE",
        "OTHER",
      ],
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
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
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamWorker",
      default: null,
    },
    workerLedgerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamWorkerLedger",
      default: null,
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

mokamExpenseSchema.index({ expenseDate: -1 });
mokamExpenseSchema.index({ category: 1, expenseDate: -1 });
mokamExpenseSchema.index({ referenceType: 1, referenceId: 1 });

const MokamExpense = mongoose.model("MokamExpense", mokamExpenseSchema);

export default MokamExpense;
