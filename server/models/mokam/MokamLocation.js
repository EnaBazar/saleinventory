import mongoose from "mongoose";

const mokamLocationSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },
    locationName: {
      type: String,
      required: true,
      trim: true,
    },
    locationType: {
      type: String,
      enum: ["MOKAM", "GODOWN", "COLD_STORAGE", "SHOP", "OTHER"],
      required: true,
      default: "OTHER",
    },
    address: {
      type: String,
      default: "",
      trim: true,
    },
    mobile: {
      type: String,
      default: "",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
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

mokamLocationSchema.index({ locationName: 1 });

const MokamLocation = mongoose.model(
  "MokamLocation",
  mokamLocationSchema
);

export default MokamLocation;
