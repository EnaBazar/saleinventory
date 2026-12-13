
export const getAgentStatus = async (req, res) => {
  try {
    res.status(200).json({
      success: true,
      agent: "SaleInventory AI Agent",
      status: "online",
      mode: "demo",
      aiConnected: false,
      message: "AI Agent Backend is working successfully.",
      features: [
        "Sales Invoice",
        "Purchase Management",
        "Customer Management",
        "Supplier Management",
        "Expense Management",
        "Accounts",
        "Reports"
      ]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "AI Agent status check failed.",
      error: error.message
    });
  }
};
export const chatWithAgent = async (req, res) => {
  try {
    const { message } = req.body;

    res.status(200).json({
      success: true,
      mode: "demo",
      userMessage: message,
      reply: `আপনার নির্দেশ পেয়েছি: ${message}। AI Agent Demo Mode-এ চলছে।`,
      aiConnected: false
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "AI Agent chat failed.",
      error: error.message
    });
  }
};