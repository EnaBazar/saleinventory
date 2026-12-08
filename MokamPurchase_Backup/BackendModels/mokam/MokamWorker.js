import mongoose from "mongoose";

const mokamWorkerSchema = new mongoose.Schema(
  {
    workerName: {
      type: String,
      required: true,
      trim: true,
    },
    mobile: {
      type: String,
      default: "",
      trim: true,
    },
    address: {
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

mokamWorkerSchema.index({ workerName: 1 });
mokamWorkerSchema.index({ mobile: 1 });

const MokamWorker = mongoose.model("MokamWorker", mokamWorkerSchema);

export default MokamWorker;
