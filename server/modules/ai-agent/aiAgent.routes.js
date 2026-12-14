
import express from "express";
import {
  getAgentStatus,
  chatWithAgent,
  confirmCustomerCreation,
} from "./aiAgent.controller.js";

import { validateAgentMessage } from "./aiAgent.validator.js";
import requirePermission from "../../middleware/requirePermission.js";

const router = express.Router();

router.get("/status", getAgentStatus);

router.post("/chat", validateAgentMessage, chatWithAgent);

router.post(
  "/customer/confirm",
  requirePermission("customers", "create"),
  confirmCustomerCreation
);

export default router;
