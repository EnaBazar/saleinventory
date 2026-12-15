
import express from "express";
import {
  getAgentStatus,
  chatWithAgent,
  confirmCustomerCreation,
  confirmCustomerUpdate,
  confirmCustomerPayment,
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

router.post(
  "/customer/update/confirm",
  (req, res, next) => {
  
    next();
  },
  requirePermission("customers", "edit"),
  confirmCustomerUpdate
);

router.post(
  "/customer/payment/confirm",
  requirePermission("customers", "payments"),
  confirmCustomerPayment
);

export default router;
