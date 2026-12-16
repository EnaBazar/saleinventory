
import jwt from "jsonwebtoken";
import crypto from "crypto";
import Admin from "../models/Admin.js";
import LoginSession from "../models/LoginSession.js";

const SESSION_IDLE_TIMEOUT = 5 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export default async function requireAdmin(req, res, next) {
  try {
    const token = req.cookies?.adminToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "প্রথমে Admin Login করুন",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Server JWT configuration missing",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const tokenHash = hashToken(token);

    const session = await LoginSession.findOne({
      adminId: decoded.adminId,
      tokenHash,
    });

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Login session শেষ হয়েছে। আবার Login করুন",
      });
    }

    const inactiveTime = Date.now() - new Date(session.lastActivityAt).getTime();

    if (inactiveTime >= SESSION_IDLE_TIMEOUT) {
      await LoginSession.deleteOne({ _id: session._id });

      return res.status(401).json({
        success: false,
        message: "৩০ মিনিট কোনো কাজ না করায় Login session শেষ হয়েছে। আবার Login করুন",
      });
    }

await LoginSession.updateOne(
  { _id: session._id },
  { $set: { lastActivityAt: new Date() } }
);

    const admin = await Admin.findById(decoded.adminId);

    if (!admin || !admin.isActive) {
      await LoginSession.deleteOne({ _id: session._id });

      return res.status(401).json({
        success: false,
        message: "Admin account পাওয়া যায়নি অথবা বন্ধ আছে",
      });
    }

    req.admin = {
      adminId: admin._id,
      name: admin.name,
      username: admin.username,
      role: admin.role,
      permissions: admin.permissions || {},
      sessionId: session._id,
      tokenHash,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Login session শেষ হয়েছে। আবার Login করুন",
    });
  }
}
