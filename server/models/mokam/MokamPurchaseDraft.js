
import mongoose from "mongoose";

const mokamPurchaseDraftSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      unique: true,
      index: true,
    },

    purchaseDate: {
      type: Date,
      default: Date.now,
    },

    mokamName: {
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
draftProduct: {
  type: mongoose.Schema.Types.Mixed,
  default: {},
},
    products: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    otherCosts: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const MokamPurchaseDraft = mongoose.model(
  "MokamPurchaseDraft",
  mokamPurchaseDraftSchema
);

export default MokamPurchaseDraft;
