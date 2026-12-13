
import express from "express";
import mongoose from "mongoose";
import MokamMasterInvoice from "../../models/mokam/MokamMasterInvoice.js";
import MokamChalan from "../../models/mokam/MokamChalan.js";

const router = express.Router();

const getAdminId = (req) => req.admin?.adminId;

const escapeRegex = (value = "") =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");



function getBanglaChallanSerial(number) {
  const firstTwenty = [
    "",
    "প্রথম",
    "দ্বিতীয়",
    "তৃতীয়",
    "চতুর্থ",
    "পঞ্চম",
    "ষষ্ঠ",
    "সপ্তম",
    "অষ্টম",
    "নবম",
    "দশম",
    "একাদশ",
    "দ্বাদশ",
    "ত্রয়োদশ",
    "চতুর্দশ",
    "পঞ্চদশ",
    "ষোড়শ",
    "সপ্তদশ",
    "অষ্টাদশ",
    "ঊনবিংশ",
    "বিংশ",
  ];

  const numbers21to99 = [
    "",
    "",
    "একুশ",
    "বাইশ",
    "তেইশ",
    "চব্বিশ",
    "পঁচিশ",
    "ছাব্বিশ",
    "সাতাশ",
    "আটাশ",
    "ঊনত্রিশ",
    "ত্রিশ",
    "একত্রিশ",
    "বত্রিশ",
    "তেত্রিশ",
    "চৌত্রিশ",
    "পঁয়ত্রিশ",
    "ছত্রিশ",
    "সাঁইত্রিশ",
    "আটত্রিশ",
    "ঊনচল্লিশ",
    "চল্লিশ",
    "একচল্লিশ",
    "বিয়াল্লিশ",
    "তেতাল্লিশ",
    "চুয়াল্লিশ",
    "পঁয়তাল্লিশ",
    "ছেচল্লিশ",
    "সাতচল্লিশ",
    "আটচল্লিশ",
    "ঊনপঞ্চাশ",
    "পঞ্চাশ",
    "একান্ন",
    "বাহান্ন",
    "তিপ্পান্ন",
    "চুয়ান্ন",
    "পঞ্চান্ন",
    "ছাপ্পান্ন",
    "সাতান্ন",
    "আটান্ন",
    "ঊনষাট",
    "ষাট",
    "একষট্টি",
    "বাষট্টি",
    "তেষট্টি",
    "চৌষট্টি",
    "পঁয়ষট্টি",
    "ছেষট্টি",
    "সাতষট্টি",
    "আটষট্টি",
    "ঊনসত্তর",
    "সত্তর",
    "একাত্তর",
    "বাহাত্তর",
    "তিয়াত্তর",
    "চুয়াত্তর",
    "পঁচাত্তর",
    "ছিয়াত্তর",
    "সাতাত্তর",
    "আটাত্তর",
    "ঊনআশি",
    "আশি",
    "একাশি",
    "বিরাশি",
    "তিরাশি",
    "চুরাশি",
    "পঁচাশি",
    "ছিয়াশি",
    "সাতাশি",
    "আটাশি",
    "ঊননব্বই",
    "নব্বই",
    "একানব্বই",
    "বিরানব্বই",
    "তিরানব্বই",
    "চুরানব্বই",
    "পঁচানব্বই",
    "ছিয়ানব্বই",
    "সাতানব্বই",
    "আটানব্বই",
    "নিরানব্বই",
  ];

  if (number >= 1 && number <= 20) {
    return `${firstTwenty[number]} চালান`;
  }

  if (number >= 21 && number <= 99) {
    return `${numbers21to99[number]}তম চালান`;
  }

  if (number === 100) {
    return "একশততম চালান";
  }

  return `${number}তম চালান`;
}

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

    const [invoices, usedMasterInvoices, totalInvoiceCount] =
      await Promise.all([
        MokamMasterInvoice.find(filter)
          .sort({ invoiceDate: -1, createdAt: -1 })
          .lean(),

        MokamChalan.distinct("masterInvoiceId", {
          adminId,
          masterInvoiceId: { $ne: null },
        }),

        MokamMasterInvoice.countDocuments({ adminId }),
      ]);

    const usedInvoiceIds = new Set(
      usedMasterInvoices.map((id) => String(id))
    );

    const updatedInvoices = invoices.map((invoice) => ({
      ...invoice,
      challanCreated: usedInvoiceIds.has(String(invoice._id)),
    }));

const nextChallanSerial = getBanglaChallanSerial(
  totalInvoiceCount + 1
);
    return res.json({
      success: true,
      invoices: updatedInvoices,
      nextChallanSerial,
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


const totalInvoiceCount = await MokamMasterInvoice.countDocuments({
  adminId,
});

const challanSerial = getBanglaChallanSerial(
  totalInvoiceCount + 1
);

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
  const challanSerial = String(req.body.challanSerial || "").trim();

  if (!challanSerial) {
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
