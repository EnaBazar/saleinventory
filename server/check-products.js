import "dotenv/config";
import mongoose from "mongoose";
import Product from "./models/Product.js";

await mongoose.connect(process.env.MONGODB_URI);

const ids = [
  "6b18072587edb98512b309e2",
  "6b102db1b7492cbb45dded1a"
];

const products = await Product.find({
  _id: { $in: ids }
}).lean();

console.log(JSON.stringify(products, null, 2));

await mongoose.disconnect();
