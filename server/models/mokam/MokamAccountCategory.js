
import mongoose from "mongoose";

const mokamAccountCategorySchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },

    categoryType: {
      type: String,
      enum: ["DEPOSIT", "EXPENSE"],
      required: true,
    },

    categoryName: {
      type: String,
      required: true,
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

mokamAccountCategorySchema.index(
  { adminId: 1, categoryType: 1, categoryName: 1 },
  { unique: true }
);

const MokamAccountCategory = mongoose.model(
  "MokamAccountCategory",
  mokamAccountCategorySchema
);

export default MokamAccountCategory;
