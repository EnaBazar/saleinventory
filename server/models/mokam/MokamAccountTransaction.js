import mongoose from "mongoose";

const mokamAccountTransactionSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },

    transactionNumber: {
      type: String,
      required: true,
      trim: true,
    },

    transactionType: {
      type: String,
      enum: [
        "MONEY_RECEIVED",
        "CHALLAN_EXPENSE",
        "CHALLAN_PAYMENT",
        "PURCHASE_PAYMENT",
        "OTHER_EXPENSE",
        "LOAN_REPAYMENT",
      ],
      required: true,
    },

    sourceType: {
      type: String,
      enum: ["LOAN", "OTHER_INCOME", ""],
      default: "",
    },

    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamAccountCategory",
      default: null,
      index: true,
    },

    transactionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    paymentMethod: {
      type: String,
      enum: ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "OTHER", ""],
      required: function () {
        return this.transactionType !== "CHALLAN_EXPENSE";
      },
      default: "",
    },

    partyName: {
      type: String,
      default: "",
      trim: true,
    },

    expenseCategory: {
      type: String,
      default: "",
      trim: true,
    },

    challanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamChalan",
      default: null,
    },

    challanNumber: {
      type: String,
      default: "",
      trim: true,
    },

    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamPurchase",
      default: null,
      index: true,
    },

    purchaseNumber: {
      type: String,
      default: "",
      trim: true,
    },

    purchaseProductName: {
      type: String,
      default: "",
      trim: true,
    },

    purchasePaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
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

mokamAccountTransactionSchema.index({
  adminId: 1,
  transactionDate: -1,
});

mokamAccountTransactionSchema.index({
  adminId: 1,
  transactionType: 1,
});

mokamAccountTransactionSchema.index({
  adminId: 1,
  challanId: 1,
});

mokamAccountTransactionSchema.index({
  adminId: 1,
  purchaseId: 1,
});

mokamAccountTransactionSchema.index(
  {
    adminId: 1,
    purchasePaymentId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      purchasePaymentId: { $type: "objectId" },
    },
  }
);

const MokamAccountTransaction = mongoose.model(
  "MokamAccountTransaction",
  mokamAccountTransactionSchema
);
mokamAccountTransactionSchema.index({
  adminId: 1,
  masterInvoiceId: 1,
  transactionDate: -1,
});
export default MokamAccountTransaction;