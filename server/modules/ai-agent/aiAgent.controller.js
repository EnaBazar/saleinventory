
import { processAgentMessage } from "./aiAgent.service.js";

export const getAgentStatus = async (req, res) => {
  try {
    res.status(200).json({
      success: true,
      agent: "SaleInventory AI Agent",
      status: "online",
      mode: "local-agent",
      aiConnected: false,
      message: "AI Agent is ready.",
      features: ["Customer Management"],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "AI Agent status check failed.",
      error: error.message,
    });
  }
};

export const chatWithAgent = async (req, res) => {
  try {
    const { message } = req.body;

    const result = processAgentMessage(message);

    return res.status(200).json({
      ...result,
      mode: "local-agent",
      aiConnected: false,
    });
  } catch (error) {
    console.error("AI Agent Error:", error);

    return res.status(500).json({
      success: false,
      message: "AI Agent chat failed.",
      error: error.message,
    });
  }
};
