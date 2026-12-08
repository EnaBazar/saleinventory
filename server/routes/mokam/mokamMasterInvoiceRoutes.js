
import express from "express";
import mongoose from "mongoose";
import MokamMasterInvoice from "../../models/mokam/MokamMasterInvoice.js";

const router = express.Router();

const getAdminId = (req) => req.admin?.adminId;

const escapeRegex = (value = "") =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Master Invoice List
router.get("/", async (req, res) => {
  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const search = String(req.query.search || "").trim();
    const filter = { adminId };

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { invoiceNumber: regex },
        { supplierName: regex },
        { supplierMobile: regex },
      ];
    }

    const invoices = await MokamMasterInvoice.find(filter)
      .sort({ invoiceDate: -1, createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      invoices,
    });
  } catch (error) {
    console.error("Master Invoice list error:", error);
    return res.status(500).json({
      success: false,
      message: "Master Invoice list load failed",
    });
  }
});

// Single Master Invoice Details
router.get("/:id", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { id } = req.params;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Invoice ID",
      });
    }

    const invoice = await MokamMasterInvoice.findOne({
      _id: id,
      adminId,
    }).lean();

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Master Invoice not found",
      });
    }

    return res.json({
      success: true,
      invoice,
    });
  } catch (error) {
    console.error("Master Invoice details error:", error);
    return res.status(500).json({
      success: false,
      message: "Master Invoice details load failed",
    });
  }
});

// Create Master Invoice with automatic Invoice Number
router.post("/", async (req, res) => {
  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const supplierName = String(req.body.supplierName || "").trim();
    const supplierMobile = String(req.body.supplierMobile || "").trim();
    const invoiceDate = req.body.invoiceDate
      ? new Date(req.body.invoiceDate)
      : new Date();

    const challanSerial = Number(req.body.challanSerial || 1);
    const notes = String(req.body.notes || "").trim();

    if (!supplierName) {
      return res.status(400).json({
        success: false,
        message: "Supplier name is required",
      });
    }

    if (Number.isNaN(invoiceDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice date",
      });
    }

    if (!Number.isInteger(challanSerial) || challanSerial < 1) {
      return res.status(400).json({
        success: false,
        message: "Valid challan serial is required",
      });
    }

    const year = invoiceDate.getUTCFullYear();
    const prefix = `MM-${year}-`;

    // Duplicate collision হলে পরের নম্বর চেষ্টা করবে
    let invoice = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await MokamMasterInvoice.countDocuments({
        adminId,
        invoiceNumber: {
          $regex: `^${prefix}`,
        },
      });

      const invoiceNumber =
        `${prefix}${String(count + 1 + attempt).padStart(5, "0")}`;

      try {
        invoice = await MokamMasterInvoice.create({
          adminId,
          invoiceNumber,
          invoiceDate,
          challanSerial,
          supplierName,
          supplierMobile,
          notes,
          createdBy: adminId,
        });

        break;
      } catch (error) {
        if (error.code !== 11000) {
          throw error;
        }
      }
    }

    if (!invoice) {
      return res.status(409).json({
        success: false,
        message: "Invoice number তৈরি করা যায়নি। আবার চেষ্টা করুন।",
      });
    }

    return res.status(201).json({
      success: true,
      invoice,
      message: "Master Invoice created successfully",
    });
  } catch (error) {
    console.error("Master Invoice create error:", error);
    return res.status(500).json({
      success: false,
      message: "Master Invoice create failed",
    });
  }
});

// Edit Master Invoice supplier information
router.put("/:id", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { id } = req.params;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Invoice ID",
      });
    }

    const supplierName = String(req.body.supplierName || "").trim();

    if (!supplierName) {
      return res.status(400).json({
        success: false,
        message: "Supplier name is required",
      });
    }

    const updateData = {
      supplierName,
      supplierMobile: String(req.body.supplierMobile || "").trim(),
      notes: String(req.body.notes || "").trim(),
    };

    if (req.body.invoiceDate !== undefined) {
      const invoiceDate = new Date(req.body.invoiceDate);

      if (Number.isNaN(invoiceDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid invoice date",
        });
      }

      updateData.invoiceDate = invoiceDate;
    }

    if (req.body.challanSerial !== undefined) {
      const challanSerial = Number(req.body.challanSerial);

      if (!Number.isInteger(challanSerial) || challanSerial < 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid challan serial",
        });
      }

      updateData.challanSerial = challanSerial;
    }

    const invoice = await MokamMasterInvoice.findOneAndUpdate(
      { _id: id, adminId },
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Master Invoice not found",
      });
    }

    return res.json({
      success: true,
      invoice,
      message: "Master Invoice updated successfully",
    });
  } catch (error) {
    console.error("Master Invoice update error:", error);
    return res.status(500).json({
      success: false,
      message: "Master Invoice update failed",
    });
  }
});

export default router;
