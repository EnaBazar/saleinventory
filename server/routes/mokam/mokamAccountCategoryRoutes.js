
import express from "express";
import mongoose from "mongoose";
import MokamAccountCategory from "../../models/mokam/MokamAccountCategory.js";
import MokamAccountTransaction from "../../models/mokam/MokamAccountTransaction.js";

const router = express.Router();

const getAdminId = (req) => req.admin?.adminId;

const allowedTypes = ["DEPOSIT", "EXPENSE"];

router.get("/", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    if (!adminId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const filter = { adminId };
    if (allowedTypes.includes(req.query.type)) {
      filter.categoryType = req.query.type;
    }

    const categories = await MokamAccountCategory.find(filter)
      .sort({ categoryType: 1, categoryName: 1 })
      .lean();

    return res.json({ success: true, categories });
  } catch (error) {
    console.error("Mokam category list error:", error);
    return res.status(500).json({ success: false, message: "Category load failed" });
  }
});

router.post("/", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { categoryType, categoryName } = req.body;

    if (!adminId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const name = String(categoryName || "").trim();

    if (!allowedTypes.includes(categoryType) || !name) {
      return res.status(400).json({
        success: false,
        message: "Valid category type and name are required",
      });
    }

    const category = await MokamAccountCategory.create({
      adminId,
      categoryType,
      categoryName: name,
    });

    return res.status(201).json({ success: true, category });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "এই Category আগে থেকেই আছে",
      });
    }

    console.error("Mokam category create error:", error);
    return res.status(500).json({ success: false, message: "Category create failed" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { id } = req.params;
    const name = String(req.body.categoryName || "").trim();

    if (!adminId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    if (!mongoose.Types.ObjectId.isValid(id) || !name) {
      return res.status(400).json({ success: false, message: "Invalid category data" });
    }

    const category = await MokamAccountCategory.findOneAndUpdate(
      { _id: id, adminId },
      { $set: { categoryName: name } },
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json({ success: false, message: "Category not found" });
    }

    return res.json({ success: true, category });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "এই Category আগে থেকেই আছে",
      });
    }

    console.error("Mokam category update error:", error);
    return res.status(500).json({ success: false, message: "Category update failed" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { id } = req.params;

    if (!adminId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid category ID" });
    }

    const category = await MokamAccountCategory.findOne({
      _id: id,
      adminId,
    });

    if (!category) {
      return res.status(404).json({ success: false, message: "Category not found" });
    }

    const used = await MokamAccountTransaction.exists({
      adminId,
      categoryId: category._id,
      isVoided: false,
    });

    if (used) {
      return res.status(400).json({
        success: false,
        message: "এই Category transaction-এ ব্যবহৃত হয়েছে, তাই Delete করা যাবে না",
      });
    }

    await category.deleteOne();

    return res.json({ success: true, message: "Category deleted successfully" });
  } catch (error) {
    console.error("Mokam category delete error:", error);
    return res.status(500).json({ success: false, message: "Category delete failed" });
  }
});

export default router;
