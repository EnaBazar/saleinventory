import express from "express";
import MokamFarmer from "../../models/mokam/MokamFarmer.js";

const router = express.Router();

const escapeRegex = (value = "") =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Search farmers by name
router.get("/", async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();

    const filter = { isActive: true };

    if (search) {
      filter.farmerName = {
        $regex: escapeRegex(search),
        $options: "i",
      };
    }

    const farmers = await MokamFarmer.find(filter)
      .sort({ farmerName: 1 })
      .limit(15)
      .lean();

    return res.json({ success: true, farmers });
  } catch (error) {
    console.error("Mokam farmer search error:", error);
    return res.status(500).json({
      success: false,
      message: "Farmer search failed.",
    });
  }
});

// Save or update farmer
router.post("/", async (req, res) => {
  try {
    const farmerName = String(req.body.farmerName || "").trim();
    const address = String(req.body.address || "").trim();
    const mobile = String(req.body.mobile || "").trim() || "000";

    if (!farmerName || !address) {
      return res.status(400).json({
        success: false,
        message: "Farmer name and address are required.",
      });
    }

    const farmer = await MokamFarmer.findOneAndUpdate(
      {
        farmerName: {
          $regex: `^${escapeRegex(farmerName)}$`,
          $options: "i",
        },
        address: {
          $regex: `^${escapeRegex(address)}$`,
          $options: "i",
        },
      },
      {
        $set: {
          farmerName,
          address,
          mobile,
          isActive: true,
        },
        $setOnInsert: {
          createdBy: req.admin?.adminId || undefined,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(200).json({
      success: true,
      farmer,
      message: "Farmer saved successfully.",
    });
  } catch (error) {
    console.error("Mokam farmer save error:", error);
    return res.status(500).json({
      success: false,
      message: "Farmer save failed.",
    });
  }
});

export default router;
