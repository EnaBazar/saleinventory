
import mongoose from "mongoose";

const roundKg = (value) => Math.round(value * 1000) / 1000;

const paymentSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    paymentMethod: {
      type: String,
      enum: ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "OTHER"],
      default: "CASH",
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    recordedBy: {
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

const locationAllocationSchema = new mongoose.Schema(
  {
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MokamLocation",
      required: true,
    },
    locationName: {
      type: String,
      required: true,
      trim: true,
    },
    bags: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Bag count must be a whole number.",
      },
    },
    bagWeights: {
      type: [Number],
      required: true,
      validate: {
        validator: (weights) =>
          weights.length > 0 &&
          weights.every(
            (weight) => Number.isFinite(weight) && weight > 0
          ),
        message: "Every allocated bag must have a valid weight.",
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

const mokamPurchaseProductSchema = new mongoose.Schema(
  {
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    farmerName: {
      type: String,
      required: true,
      trim: true,
    },
    farmerAddress: {
      type: String,
      required: true,
      trim: true,
    },
    farmerMobile: {
      type: String,
      default: "000",
      trim: true,
    },
    bags: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Bag count must be a whole number.",
      },
    },
    bagWeights: {
      type: [Number],
      required: true,
      validate: {
        validator: (weights) =>
          weights.length > 0 &&
          weights.every(
            (weight) => Number.isFinite(weight) && weight > 0
          ),
        message: "Every bag must have a valid weight.",
      },
    },
    totalWeightKg: {
      type: Number,
      required: true,
      min: 0,
    },
    ratePerMon: {
      type: Number,
      required: true,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    // Farmer payment information
    paidAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    dueAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    paymentStatus: {
      type: String,
      enum: ["DUE", "PARTIAL", "PAID"],
      default: "DUE",
    },
    payments: {
      type: [paymentSchema],
      default: [],
    },

    // Location allocation will be handled later during Chalan.
    // Kept optional for compatibility with older purchases.
    locationAllocations: {
      type: [locationAllocationSchema],
      default: [],
    },
  },
  { _id: true }
);

const otherCostSchema = new mongoose.Schema(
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

const mokamPurchaseSchema = new mongoose.Schema(
  {
    purchaseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    purchaseDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    mokamName: {
      type: String,
      required: true,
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
    products: {
      type: [mokamPurchaseProductSchema],
      required: true,
      validate: {
        validator: (products) => products.length > 0,
        message: "At least one purchase product is required.",
      },
    },
    otherCosts: {
      type: [otherCostSchema],
      default: [],
    },
    totalBags: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalWeightKg: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalProductAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalOtherCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    grandTotal: {
      type: Number,
      min: 0,
      default: 0,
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
  },
  { timestamps: true }
);

mokamPurchaseSchema.pre("validate", function () {
  let totalBags = 0;
  let totalWeightKg = 0;
  let totalProductAmount = 0;

  for (const product of this.products) {
    const weights = product.bagWeights || [];

    if (weights.length !== product.bags) {
      product.invalidate(
        "bagWeights",
        "Number of bag weights must equal the bag count."
      );
    }

    const productWeight = roundKg(
      weights.reduce((sum, weight) => sum + Number(weight || 0), 0)
    );

    product.totalWeightKg = productWeight;
    product.totalAmount = roundKg(
      (productWeight / 40) * product.ratePerMon
    );

    // Recalculate payment totals from payment history
    const paidAmount = roundKg(
      (product.payments || []).reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      )
    );

    product.paidAmount = paidAmount;
    product.dueAmount = roundKg(
      Math.max(0, product.totalAmount - paidAmount)
    );

    if (product.dueAmount <= 0.001) {
      product.dueAmount = 0;
      product.paymentStatus = "PAID";
    } else if (product.paidAmount > 0) {
      product.paymentStatus = "PARTIAL";
    } else {
      product.paymentStatus = "DUE";
    }

    if (paidAmount > product.totalAmount + 0.001) {
      product.invalidate(
        "payments",
        "Total payment cannot exceed the product amount."
      );
    }

    totalBags += product.bags || 0;
    totalWeightKg += productWeight;
    totalProductAmount += product.totalAmount || 0;
  }

  this.totalBags = totalBags;
  this.totalWeightKg = roundKg(totalWeightKg);
  this.totalProductAmount = roundKg(totalProductAmount);

  this.totalOtherCost = roundKg(
    (this.otherCosts || []).reduce(
      (sum, cost) => sum + Number(cost.amount || 0),
      0
    )
  );

  this.grandTotal = roundKg(
    this.totalProductAmount + this.totalOtherCost
  );
});

mokamPurchaseSchema.index({ purchaseDate: -1 });
mokamPurchaseSchema.index({ "products.productName": 1 });
mokamPurchaseSchema.index({ "products.farmerName": 1 });
mokamPurchaseSchema.index({ "products.paymentStatus": 1 });

const MokamPurchase =
  mongoose.models.MokamPurchase ||
  mongoose.model("MokamPurchase", mokamPurchaseSchema);

export default MokamPurchase;
