import "dotenv/config";
import mongoose from "mongoose";
import Product from "./models/Product.js";

await mongoose.connect(process.env.MONGODB_URI);

const products = await Product.find({
  productName: "পেয়াজ"
}).select("_id productName category subcategory brand isActive currentStockKg currentStockBags").lean();

console.log("TOTAL:", products.length);
console.log(JSON.stringify(products, null, 2));

await mongoose.disconnect();
