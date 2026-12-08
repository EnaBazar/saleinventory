import mongoose from "mongoose";

const mokamFarmerSchema = new mongoose.Schema(
  {
    farmerName: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    mobile: {
      type: String,
      trim: true,
      default: "000",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
    },
  },
  { timestamps: true }
);

mokamFarmerSchema.index(
  { farmerName: 1, address: 1 },
  { unique: true }
);

export default mongoose.models.MokamFarmer ||
  mongoose.model("MokamFarmer", mokamFarmerSchema);
