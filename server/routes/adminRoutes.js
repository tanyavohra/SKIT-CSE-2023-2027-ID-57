
const express = require("express");
const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");
const Profile = require("../models/Profile");

const router = express.Router();

// Middleware: Allow only admins
const adminMiddleware = async (req, res, next) => {
  try {
    const admin = await User.findById(req.userId);

    if (!admin || admin.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only.",
      });
    }

    next();
  } catch (error) {
    console.error("Admin authorization error:", error.message);

    return res.status(500).json({
      message: "Server error",
    });
  }
};

// Get all pending registrations
router.get(
  "/pending-users",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const users = await User.find({
        status: "pending_review",
      })
        .select("-password")
        .sort({ createdAt: -1 });

      return res.status(200).json({
        count: users.length,
        users,
      });
    } catch (error) {
      console.error("Fetch pending users error:", error.message);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);
// Get all approved and suspended users
router.get(
  "/users",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const users = await User.find({
        status: { $in: ["approved", "suspended"] },
      })
        .select("-password")
        .sort({ createdAt: -1 });

      return res.status(200).json({
        count: users.length,
        users,
      });
    } catch (error) {
      console.error("Fetch users error:", error.message);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);

// Approve a user registration and automatically create a basic profile
router.patch(
  "/approve/:userId",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const user = await User.findById(req.params.userId);

      if (!user) {
        return res.status(404).json({
          message: "User not found",
        });
      }

      if (user.status !== "pending_review") {
        return res.status(400).json({
          message: "User is not waiting for approval",
        });
      }

      user.status = "approved";
      user.statusMessage = "";

      await user.save();

      // Automatically create a basic profile if one doesn't exist
      await Profile.findOneAndUpdate(
        { userId: user._id },
        {
          $setOnInsert: {
            userId: user._id,
            branch: user.branch,
            graduationYear:
              user.role === "student"
                ? user.batchYear
                : user.graduationYear,
            department: user.department,
          },
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true,
        }
      );

      return res.status(200).json({
        message: "User approved and profile created successfully",
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
        },
      });
    } catch (error) {
      console.error("Approve user error:", error.message);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);


// Reject a user registration
router.patch(
  "/reject/:userId",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { statusMessage } = req.body;

     if (typeof statusMessage !== "string" || !statusMessage.trim()) {
        return res.status(400).json({
          message: "Rejection reason is required",
        });
      }

      const user = await User.findById(req.params.userId);

      if (!user) {
        return res.status(404).json({
          message: "User not found",
        });
      }

      if (user.status !== "pending_review") {
        return res.status(400).json({
          message: "User is not waiting for approval",
        });
      }

      user.status = "rejected";
      user.statusMessage = statusMessage.trim();

      await user.save();

      return res.status(200).json({
        message: "User registration rejected",
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          statusMessage: user.statusMessage,
        },
      });
    } catch (error) {
      console.error("Reject user error:", error.message);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);


// Request changes in user registration
router.patch(
  "/request-changes/:userId",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { statusMessage } = req.body;

      if (typeof statusMessage !== "string" || !statusMessage.trim()) {
        return res.status(400).json({
          message: "Please provide the required changes",
        });
      }

      const user = await User.findById(req.params.userId);

      if (!user) {
        return res.status(404).json({
          message: "User not found",
        });
      }

      if (user.status !== "pending_review") {
        return res.status(400).json({
          message: "User is not waiting for approval",
        });
      }

      user.status = "needs_changes";
      user.statusMessage = statusMessage.trim();

      await user.save();

      return res.status(200).json({
        message: "Changes requested successfully",
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          statusMessage: user.statusMessage,
        },
      });
    } catch (error) {
      console.error("Request changes error:", error.message);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);


router.patch(
  "/suspend/:userId",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { statusMessage } = req.body;

     if (typeof statusMessage !== "string" || !statusMessage.trim()) {
        return res.status(400).json({
          message: "Suspension reason is required",
        });
      }

      const user = await User.findById(req.params.userId);

      if (!user) {
        return res.status(404).json({
          message: "User not found",
        });
      }

      if (user.status !== "approved") {
        return res.status(400).json({
          message: "Only approved users can be suspended",
        });
      }

      user.status = "suspended";
      user.statusMessage = statusMessage.trim();
      user.tokenVersion = (user.tokenVersion || 0) + 1;

      await user.save();

      return res.status(200).json({
        message: "User suspended successfully",
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          statusMessage: user.statusMessage,
        },
      });
    } catch (error) {
      console.error("Suspend user error:", error.message);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);


router.patch(
  "/reactivate/:userId",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const user = await User.findById(req.params.userId);

      if (!user) {
        return res.status(404).json({
          message: "User not found",
        });
      }

      if (user.status !== "suspended") {
        return res.status(400).json({
          message: "Only suspended users can be reactivated",
        });
      }

      user.status = "approved";
      user.statusMessage = "";

      await user.save();

      return res.status(200).json({
        message: "User reactivated successfully. Please log in again.",
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          statusMessage: user.statusMessage,
        },
      });
    } catch (error) {
      console.error("Reactivate user error:", error.message);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);



module.exports = router;
