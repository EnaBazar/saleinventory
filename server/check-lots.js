import "dotenv/config";
import mongoose from "mongoose";
import Lot from "./models/Lot.js";

await mongoose.connect(process.env.MONGODB_URI);

const lots = await Lot.find({
  lotCode: { $in: ["PRD-LOT-397694", "PRD-LOT-893129"] }
}).select("lotCode productId productName status remainingBags").lean();

console.log("FOUND:", lots.length);
console.log(JSON.stringify(lots, null, 2));

await mongoose.disconnect();
