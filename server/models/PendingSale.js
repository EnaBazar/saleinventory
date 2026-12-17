import mongoose from "mongoose";

const pendingSaleItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },
    productName: { type: String, default: "" },
    categoryName: { type: String, default: "" },

    lotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lot",
      default: null,
    },
    lotCode: { type: String, default: "" },

    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null,
    },
    supplierName: { type: String, default: "" },

    stockType: {
      type: String,
      enum: ["OWN", "COMMISSION"],
      default: "OWN",
    },

    bags: { type: Number, default: 0, min: 0 },
    weightKg: { type: Number, default: 0, min: 0 },
    purchasePricePerKg: { type: Number, default: 0, min: 0 },
    saleRatePerKg: { type: Number, default: 0, min: 0 },
    commissionRatePerKg: { type: Number, default: 0, min: 0 },
    labourRatePerBag: { type: Number, default: 0, min: 0 },

    productTotal: { type: Number, default: 0 },
    commissionTotal: { type: Number, default: 0 },
    labourTotal: { type: Number, default: 0 },
    lineTotal: { type: Number, default: 0 },
    costTotal: { type: Number, default: 0 },
    profit: { type: Number, default: 0 },
  },
  { _id: true }
);

const pendingSaleSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
    },
    customerName: { type: String, default: "" },
    companyName: { type: String, default: "" },
    customerMobile: { type: String, default: "" },
    customerAddress: { type: String, default: "" },

    invoiceDate: { type: Date, default: Date.now },

    items: {
      type: [pendingSaleItemSchema],
      default: [],
    },

    totalBags: { type: Number, default: 0 },
    totalWeightKg: { type: Number, default: 0 },
    productTotal: { type: Number, default: 0 },
    commissionTotal: { type: Number, default: 0 },
    labourTotal: { type: Number, default: 0 },
    otherCost: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    totalPayable: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    dueAmount: { type: Number, default: 0 },

    paymentMethod: { type: String, default: "CASH" },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      default: null,
    },
    paymentReference: { type: String, default: "" },
    notes: { type: String, default: "" },
        finalizedSaleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sale",
      default: null,
    },
  },
  { timestamps: true }
);

pendingSaleSchema.index({ updatedAt: -1 });

export default mongoose.model("PendingSale", pendingSaleSchema);
