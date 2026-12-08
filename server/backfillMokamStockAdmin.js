
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

import dotenv from "dotenv";
import mongoose from "mongoose";

import MokamStock from "./models/mokam/MokamStock.js";
import MokamPurchase from "./models/mokam/MokamPurchase.js";

dotenv.config();

async function backfillMokamStockAdmin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Connected");

    const stocks = await MokamStock.find({
      $or: [
        { adminId: { $exists: false } },
        { adminId: null },
      ],
    }).lean();

    console.log("Old Stocks Found:", stocks.length);

    let updated = 0;
    let unresolved = 0;

    const operations = [];

    for (const stock of stocks) {
      const purchase = await MokamPurchase.findById(
        stock.purchaseId
      ).select("adminId").lean();

      if (!purchase?.adminId) {
        unresolved++;
        console.log("Purchase Admin Missing:", stock._id);
        continue;
      }

      operations.push({
        updateOne: {
          filter: {
            _id: stock._id,
            $or: [
              { adminId: { $exists: false } },
              { adminId: null },
            ],
          },
          update: {
            $set: {
              adminId: purchase.adminId,
            },
          },
        },
      });
    }

    if (operations.length > 0) {
      const result = await MokamStock.bulkWrite(operations);

      updated = result.modifiedCount;
    }

    console.log("--------------------------------");
    console.log("Stock Admin Migration Finished");
    console.log("Updated:", updated);
    console.log("Unresolved:", unresolved);
    console.log("--------------------------------");
  } catch (error) {
    console.error("Migration Error:", error);
  } finally {
    await mongoose.disconnect();
  }
}

backfillMokamStockAdmin();
