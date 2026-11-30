import express from "express";
import mongoose from "mongoose";
import Admin from "../models/Admin.js";
import requireAdminRole from "../middleware/requireAdminRole.js";

const router = express.Router();
router.use(requireAdminRole);

const safeManager = (manager) => ({
  id: manager._id,
  name: manager.name,
  username: manager.username,
  email: manager.email || "",
  role: manager.role,
  isActive: manager.isActive,
  permissions: manager.permissions || {},
  lastLogin: manager.lastLogin || null,
  createdAt: manager.createdAt,
});

router.get("/", async (req, res) => {
  try {
    const managers = await Admin.find({ role: "MANAGER" }).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, managers: managers.map(safeManager) });
  } catch (error) {
    console.error("Load Managers Error:", error);
    return res.status(500).json({ success: false, message: "Managers load করা যায়নি" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, username, email, password, permissions = {} } = req.body;
    if (!String(name || "").trim() || !String(username || "").trim() || !password) {
      return res.status(400).json({ success: false, message: "Name, username এবং password প্রয়োজন" });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: "Password কমপক্ষে ৬ অক্ষরের হতে হবে" });
    }
    const normalizedUsername = String(username).trim().toLowerCase();
    if (await Admin.exists({ username: normalizedUsername })) {
      return res.status(409).json({ success: false, message: "এই username আগে থেকেই আছে" });
    }
    const manager = await Admin.create({
      name: String(name).trim(), username: normalizedUsername,
      email: String(email || "").trim().toLowerCase() || undefined,
      password, role: "MANAGER", permissions, isActive: true,
    });
    return res.status(201).json({ success: true, message: "Manager তৈরি হয়েছে", manager: safeManager(manager) });
  } catch (error) {
    console.error("Create Manager Error:", error);
    return res.status(500).json({ success: false, message: error.code === 11000 ? "Username অথবা email আগে থেকেই আছে" : "Manager তৈরি করা যায়নি" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid manager ID" });
    const manager = await Admin.findOne({ _id: id, role: "MANAGER" });
    if (!manager) return res.status(404).json({ success: false, message: "Manager পাওয়া যায়নি" });
    const { name, username, email, permissions } = req.body;
    if (name !== undefined) manager.name = String(name).trim();
    if (username !== undefined) manager.username = String(username).trim().toLowerCase();
    if (email !== undefined) manager.email = String(email).trim().toLowerCase() || undefined;
    if (permissions !== undefined) manager.permissions = permissions;
    await manager.save();
    return res.json({ success: true, message: "Manager update হয়েছে", manager: safeManager(manager) });
  } catch (error) {
    console.error("Update Manager Error:", error);
    return res.status(500).json({ success: false, message: error.code === 11000 ? "Username অথবা email আগে থেকেই আছে" : "Manager update করা যায়নি" });
  }
});

router.patch("/:id/password", async (req, res) => {
  try {
    const { id } = req.params;
    const { password } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid manager ID" });
    if (!password || String(password).length < 6) return res.status(400).json({ success: false, message: "Password কমপক্ষে ৬ অক্ষরের হতে হবে" });
    const manager = await Admin.findOne({ _id: id, role: "MANAGER" });
    if (!manager) return res.status(404).json({ success: false, message: "Manager পাওয়া যায়নি" });
    manager.password = password;
    await manager.save();
    return res.json({ success: true, message: "Password পরিবর্তন হয়েছে" });
  } catch (error) {
    console.error("Change Manager Password Error:", error);
    return res.status(500).json({ success: false, message: "Password পরিবর্তন করা যায়নি" });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid manager ID" });
    const manager = await Admin.findOne({ _id: id, role: "MANAGER" });
    if (!manager) return res.status(404).json({ success: false, message: "Manager পাওয়া যায়নি" });
    manager.isActive = req.body.isActive === undefined ? !manager.isActive : Boolean(req.body.isActive);
    await manager.save();
    return res.json({ success: true, message: "Manager status update হয়েছে", manager: safeManager(manager) });
  } catch (error) {
    console.error("Change Manager Status Error:", error);
    return res.status(500).json({ success: false, message: "Manager status update করা যায়নি" });
  }
});

export default router;
