import express from "express";
import {
  getAgentStatus,
  chatWithAgent
} from "./aiAgent.controller.js";

import { validateAgentMessage } from "./aiAgent.validator.js";

const router = express.Router();

router.get("/status", getAgentStatus);
router.post("/chat", validateAgentMessage, chatWithAgent);

export default router;