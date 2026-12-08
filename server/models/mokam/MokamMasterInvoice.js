
import mongoose from "mongoose";

const mokamMasterInvoiceSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },

    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },

    invoiceDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    // Challan serial: 1, 2, 3...
    challanSerial: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },

    supplierName: {
      type: String,
      required: true,
      trim: true,
    },

    supplierMobile: {
      type: String,
      default: "",
      trim: true,
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },

    status: {
      type: String,
      enum: ["ACTIVE", "COMPLETED", "CANCELLED"],
      default: "ACTIVE",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// একই Admin-এর Invoice Number ইউনিক থাকবে
mokamMasterInvoiceSchema.index(
  { adminId: 1, invoiceNumber: 1 },
  { unique: true }
);

mokamMasterInvoiceSchema.index({
  adminId: 1,
  invoiceDate: -1,
});

const MokamMasterInvoice =
  mongoose.models.MokamMasterInvoice ||
  mongoose.model("MokamMasterInvoice", mokamMasterInvoiceSchema);

export default MokamMasterInvoice;

