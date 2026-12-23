
import express from "express";
import jwt from "jsonwebtoken";
import Admin from "../models/Admin.js";
import requireAdmin from "../middleware/requireAdmin.js";
import crypto from "crypto";
import LoginSession from "../models/LoginSession.js";




const router = express.Router();

const COOKIE_NAME = "adminToken";
const TOKEN_EXPIRES_IN = "12h";

const SESSION_IDLE_TIMEOUT = 30 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}


function getCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 12 * 60 * 60 * 1000,
  };
}

// ======================================
// ADMIN LOGIN
// POST /api/auth/login
// ======================================
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username à¦à¦¬à¦‚ Password à¦¦à¦¿à¦¤à§‡ à¦¹à¦¬à§‡",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Server JWT configuration missing",
      });
    }

    const admin = await Admin.findOne({
      username: String(username).trim().toLowerCase(),
    }).select("+password");

    if (!admin || !admin.isActive) {
      return res.status(401).json({
        success: false,
        message: "Username à¦…à¦¥à¦¬à¦¾ Password à¦¸à¦ à¦¿à¦• à¦¨à§Ÿ",
      });
    }

    const passwordMatched = await admin.comparePassword(password);

    if (!passwordMatched) {
      return res.status(401).json({
        success: false,
        message: "Username à¦…à¦¥à¦¬à¦¾ Password à¦¸à¦ à¦¿à¦• à¦¨à§Ÿ",
      });
    }

const token = jwt.sign(
  {
    adminId: admin._id.toString(),
  },
  process.env.JWT_SECRET,
  {
    expiresIn: TOKEN_EXPIRES_IN,
  }
);

const now = new Date();

await LoginSession.create({
  adminId: admin._id,
  tokenHash: hashToken(token),
  lastActivityAt: now,
  expiresAt: new Date(now.getTime() + SESSION_IDLE_TIMEOUT),
});

    admin.lastLogin = new Date();
    await admin.save();

    res.cookie(COOKIE_NAME, token, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        admin: {
          id: admin._id,
          name: admin.name,
          username: admin.username,
          email: admin.email,
          role: admin.role,
          permissions: admin.permissions || {},
        },
      },
    });
  } catch (error) {
    console.error("Admin Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Login à¦•à¦°à¦¤à§‡ à¦¸à¦®à¦¸à§à¦¯à¦¾ à¦¹à§Ÿà§‡à¦›à§‡",
    });
  }
});



// ======================================
// CHECK ADMIN LOGIN
// GET /api/auth/me
// ======================================
router.get("/me", requireAdmin, (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      admin: {
        id: req.admin.adminId,
        name: req.admin.name,
        username: req.admin.username,
        role: req.admin.role,
      permissions: req.admin.permissions || {},
      permissions: req.admin.permissions || {},
      },
    },
  });
});


// UPDATE ADMIN SESSION ACTIVITY
router.post("/activity", requireAdmin, async (req, res) => {
  try {
    const now = new Date();

    await LoginSession.updateOne(
      {
        _id: req.admin.sessionId,
        tokenHash: req.admin.tokenHash,
      },
      {
        $set: {
          lastActivityAt: now,
          expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: "Session activity updated",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Session activity update failed",
    });
  }
});

// ======================================
// ADMIN LOGOUT
// POST /api/auth/logout
// ======================================

router.post("/logout", async (req, res) => {
  try {
    const token = req.cookies?.[COOKIE_NAME];

    if (token) {
      await LoginSession.deleteOne({
        tokenHash: hashToken(token),
      });
    }

    res.clearCookie(COOKIE_NAME, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Logout successful",
    });
  } catch (error) {
    res.clearCookie(COOKIE_NAME, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Logout successful",
    });
  }
});


export default router;


