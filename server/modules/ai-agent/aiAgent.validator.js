
export const validateAgentMessage = (req, res, next) => {
  const { message } = req.body;

  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid message.",
    });
  }

  if (message.length > 2000) {
    return res.status(400).json({
      success: false,
      message: "Message cannot exceed 2000 characters.",
    });
  }

  req.body.message = message.trim();

  next();
};
