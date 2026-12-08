import mongoose from "mongoose";

const mokamSettingsSchema = new mongoose.Schema(
  {
    settingKey: {
      type: String,
      required: true,
      unique: true,
      default: "MOKAM_MAIN",
    },
    purchasePrefix: {
      type: String,
      default: "MP",
      trim: true,
    },
    chalanPrefix: {
      type: String,
      default: "MC",
      trim: true,
    },
    transferPrefix: {
      type: String,
      default: "MT",
      trim: true,
    },
    expensePrefix: {
      type: String,
      default: "ME",
      trim: true,
    },
    purchaseCounter: {
      type: Number,
      default: 0,
      min: 0,
    },
    chalanCounter: {
      type: Number,
      default: 0,
      min: 0,
    },
    transferCounter: {
      type: Number,
      default: 0,
      min: 0,
    },
    expenseCounter: {
      type: Number,
      default: 0,
      min: 0,
    },
    updatedBy: {
      adminId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Admin",
        default: null,
      },
      adminName: {
        type: String,
        default: "",
      },
    },
  },
  { timestamps: true }
);

const MokamSettings = mongoose.model(
  "MokamSettings",
  mokamSettingsSchema
);

export default MokamSettings;
