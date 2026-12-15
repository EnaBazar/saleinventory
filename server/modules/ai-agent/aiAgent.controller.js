
import { processAgentMessage } from "./aiAgent.service.js";
import { prepareCustomerData } from "./aiAgent.tools.js";
import Customer from "../../models/Customer.js";
import ActivityLog from "../../models/ActivityLog.js";

export const getAgentStatus = async (req, res) => {
  res.status(200).json({
    success: true,
    agent: "SaleInventory AI Agent",
    status: "online",
    mode: "local-agent ",
    aiConnected: false,
    features: ["Customer Management", "Duplicate Detection"],
  });
};

export const chatWithAgent = async (req, res) => {
  try {
    const result = await processAgentMessage(
      req.body.message,
      req.admin.adminId
    );

    return res.status(200).json({
      ...result,
      mode: "local-agent",
      aiConnected: false,
    });
  } catch (error) {
    console.error("AI Agent Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "AI Agent chat failed.",
    });
  }
};

export const confirmCustomerCreation = async (req, res) => {
  try {
    if (req.body.confirmed !== true) {
      return res.status(400).json({
        success: false,
        message: "Customer creation confirmation is required.",
      });
    }

    const result = prepareCustomerData(req.body.customer);

    if (!result.success) {
      return res.status(400).json(result);
    }

    const normalizedMobile = String(
      result.customer.mobile || ""
    ).replace(/\D/g, "");

    if (normalizedMobile) {
      const customers = await Customer.find({
        mobile: { $exists: true, $ne: "" },
      }).select("customerName mobile address").limit(500);

      const existingCustomer = customers.find(
        (customer) =>
          String(customer.mobile || "").replace(/\D/g, "") ===
          normalizedMobile
      );

      if (existingCustomer) {
        return res.status(409).json({
          success: false,
          duplicate: true,
          message: `এই মোবাইল নম্বরটি আগে থেকেই ${existingCustomer.customerName} নামের কাস্টমারের কাছে আছে।`,
          existingCustomer,
        });
      }
    }

    const customer = await Customer.create(result.customer);

    let activityLogWarning = false;

    try {
      await ActivityLog.create({
        adminId: req.admin.adminId,
        adminName: req.admin.name,
        adminUsername: req.admin.username,
        action: "CREATE",
        module: "CUSTOMER",
        description: `Customer created by AI Assistant: ${customer.customerName}`,
        targetId: customer._id,
        targetName: customer.customerName,
        metadata: {
          source: "AI_ASSISTANT",
          customerType: customer.customerType,
        },
      });
    } catch (logError) {
      activityLogWarning = true;
      console.error("Customer Activity Log Error:", logError);
    }

    return res.status(201).json({
      success: true,
      message: `Customer ${customer.customerName} created successfully.`,
      customer,
      activityLogWarning,
    });
  } catch (error) {
    console.error("AI Customer Creation Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Customer creation failed.",
    });
  }
};
