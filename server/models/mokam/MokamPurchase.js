
import mongoose from "mongoose";

const mokamPurchaseSchema = new mongoose.Schema(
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
supplierName: {
  type: String,
  default: "",
  trim: true,
},
supplierMobile: {
  type: String,
  default: "",
  trim: true,
},
    purchaseDate: {
      type: Date,
      default: Date.now,
      required: true,
    },

    mokamName: {
      type: String,
      required: true,
      trim: true,
    },
lotNo: {
  type: String,
  default: "",
  trim: true,
},
    mokamMobile: {
      type: String,
      default: "",
      trim: true,
    },

    senderName: {
      type: String,
      default: "",
      trim: true,
    },

    senderMobile: {
      type: String,
      default: "",
      trim: true,
    },

    notes: {
      type: String,
      default: "",
    },

    products: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    otherCosts: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    totalProductAmount: {
      type: Number,
      default: 0,
    },

    totalPaid: {
      type: Number,
      default: 0,
    },

    totalDue: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

mokamPurchaseSchema.index({ adminId: 1, purchaseDate: -1 });

const MokamPurchase = mongoose.model(
  "MokamPurchase",
  mokamPurchaseSchema
);

export default MokamPurchase;
