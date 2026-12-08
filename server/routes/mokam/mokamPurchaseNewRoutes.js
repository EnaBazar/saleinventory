
import express from "express";
import MokamPurchaseDraft from "../../models/mokam/MokamPurchaseDraft.js";

const router = express.Router();

// Get logged-in user's draft
router.get("/draft", async (req, res) => {
  try {
    const draft = await MokamPurchaseDraft.findOne({
      adminId: req.admin.adminId,
    });

    return res.json({
      success: true,
      draft,
    });
  } catch (error) {
    console.error("Mokam draft load error:", error);

    return res.status(500).json({
      success: false,
      message: "Draft load করা যায়নি",
    });
  }
});

// Create or update logged-in user's single draft
router.put("/draft", async (req, res) => {
  try {
    const {
      purchaseDate,
      mokamName,
      mokamMobile,
      senderName,
      senderMobile,
      notes,
      products,
      otherCosts,
      draftProduct,
    } = req.body;

    // Validate products
    if (products !== undefined && !Array.isArray(products)) {
      return res.status(400).json({
        success: false,
        message: "Products data সঠিক নয়",
      });
    }

    // Validate other costs
    if (otherCosts !== undefined && !Array.isArray(otherCosts)) {
      return res.status(400).json({
        success: false,
        message: "Other costs data সঠিক নয়",
      });
    }

    // Validate draft product
    if (
      draftProduct !== undefined &&
      (
        typeof draftProduct !== "object" ||
        draftProduct === null ||
        Array.isArray(draftProduct)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Draft product data সঠিক নয়",
      });
    }

    // Prepare update data
    const updateData = {};

    if (purchaseDate !== undefined) updateData.purchaseDate = purchaseDate;
    if (mokamName !== undefined) updateData.mokamName = mokamName;
    if (mokamMobile !== undefined) updateData.mokamMobile = mokamMobile;
    if (senderName !== undefined) updateData.senderName = senderName;
    if (senderMobile !== undefined) updateData.senderMobile = senderMobile;
    if (notes !== undefined) updateData.notes = notes;
    if (products !== undefined) updateData.products = products;
    if (otherCosts !== undefined) updateData.otherCosts = otherCosts;
    if (draftProduct !== undefined) {
      updateData.draftProduct = draftProduct;
    }

    // Save or update one draft per logged-in admin
    const draft = await MokamPurchaseDraft.findOneAndUpdate(
      { adminId: req.admin.adminId },
      { $set: updateData },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      }
    );

    return res.json({
      success: true,
      message: "Draft সংরক্ষণ হয়েছে",
      draft,
    });
  } catch (error) {
    console.error("Mokam draft save error:", error);

    return res.status(500).json({
      success: false,
      message: "Draft সংরক্ষণ করা যায়নি",
    });
  }
});

// Delete logged-in user's draft
router.delete("/draft", async (req, res) => {
  try {
    await MokamPurchaseDraft.deleteOne({
      adminId: req.admin.adminId,
    });

    return res.json({
      success: true,
      message: "Draft মুছে ফেলা হয়েছে",
    });
  } catch (error) {
    console.error("Mokam draft delete error:", error);

    return res.status(500).json({
      success: false,
      message: "Draft মুছে ফেলা যায়নি",
    });
  }
});

export default router;
