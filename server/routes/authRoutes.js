const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Profile = require("../models/Profile");
const jwt = require("jsonwebtoken");
const authMiddleware = require("../middleware/authMiddleware");
const Message = require("../models/Message");
const Job = require("../models/Job");
const ChatRateLimit = require("../models/ChatRateLimit");


const router = express.Router();


router.post("/register", async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      role,
      branch,
      batchYear,
      graduationYear,
      department,
    } = req.body;

    const errors = {};

    // Common validation
   if (typeof fullName !== "string" || !fullName.trim()) {
  errors.fullName = "Full name is required";
}

if (typeof email !== "string" || !email.trim()) {
  errors.email = "Email is required";
} else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
  errors.email = "Enter a valid email address";
}

    if (typeof password !== "string" || !password) {
  errors.password = "Password is required";
} else if (password.length < 8) {
  errors.password = "Password must be at least 8 characters";
}

    if (!role || !["student", "alumni", "faculty"].includes(role)) {
      errors.role = "Select a valid registration role";
    }

    // Student validation
    if (role === "student") {
    if (typeof branch !== "string" || !branch.trim()) {
  errors.branch = "Branch is required";
}

    if (
  !["string", "number"].includes(typeof batchYear) ||
  String(batchYear).trim() === "" ||
  !Number.isInteger(Number(batchYear))
) {
  errors.batchYear = "Valid batch year is required";
}
    }

    // Alumni validation
    if (role === "alumni") {
      if (typeof branch !== "string" || !branch.trim()) {
  errors.branch = "Branch is required";
}

     if (
  !["string", "number"].includes(typeof graduationYear) ||
  String(graduationYear).trim() === "" ||
  !Number.isInteger(Number(graduationYear))
) {
  errors.graduationYear = "Valid graduation year is required";
}
    }

    // Faculty validation
    if (role === "faculty") {
      if (typeof department !== "string" || !department.trim()) {
  errors.department = "Department is required";
}
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: "Please correct the highlighted fields",
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check duplicate email
    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create pending account
    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role,
      status: "pending_review",
      statusMessage: "",

      ...(role === "student" && {
        branch: branch.trim(),
        batchYear: Number(batchYear),
      }),

      ...(role === "alumni" && {
        branch: branch.trim(),
        graduationYear: Number(graduationYear),
      }),

      ...(role === "faculty" && {
        department: department.trim(),
      }),
    });

    return res.status(201).json({
      message: "Registration successful. Your account is pending admin approval.",
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        statusMessage: user.statusMessage || "",
      },
    });
  } catch (error) {
    console.error("Registration error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists",
      });
    }

    return res.status(500).json({
      message: "Server error",
    });
  }
});



router.post("/resubmit", async (req, res) => {
  try {
    const {
      email,
      password,
      fullName,
      branch,
      batchYear,
      graduationYear,
      department,
    } = req.body;

    if (
  typeof email !== "string" ||
  !email.trim() ||
  typeof password !== "string" ||
  !password
) {
  return res.status(400).json({
    message: "Email and password are required",
  });
}

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    if (user.status !== "needs_changes") {
      return res.status(400).json({
        message: "Your account is not awaiting changes",
        status: user.status || "approved",
      });
    }

    const errors = {};

   if (
  fullName !== undefined &&
  (typeof fullName !== "string" || !fullName.trim())
) {
  errors.fullName = "Full name cannot be empty";
}

    if (user.role === "student") {
      if (typeof branch !== "string" || !branch.trim()) {
  errors.branch = "Branch is required";
}

   if (
  !["string", "number"].includes(typeof batchYear) ||
  String(batchYear).trim() === "" ||
  !Number.isInteger(Number(batchYear))
) {
  errors.batchYear = "Valid batch year is required";
}
    }

    if (user.role === "alumni") {
     if (typeof branch !== "string" || !branch.trim()) {
  errors.branch = "Branch is required";
}

      if (
  !["string", "number"].includes(typeof graduationYear) ||
  String(graduationYear).trim() === "" ||
  !Number.isInteger(Number(graduationYear))
) {
  errors.graduationYear = "Valid graduation year is required";
}
    }

   if (
  user.role === "faculty" &&
  (typeof department !== "string" || !department.trim())
) {
  errors.department = "Department is required";
}

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: "Please correct the highlighted fields",
        errors,
      });
    }

    if (fullName !== undefined) {
      user.fullName = fullName.trim();
    }

    if (user.role === "student") {
      user.branch = branch.trim();
      user.batchYear = Number(batchYear);
    }

    if (user.role === "alumni") {
      user.branch = branch.trim();
      user.graduationYear = Number(graduationYear);
    }

    if (user.role === "faculty") {
      user.department = department.trim();
    }

    user.status = "pending_review";
    user.statusMessage = "";

    await user.save();

    return res.status(200).json({
      message: "Details resubmitted successfully. Your account is pending admin approval.",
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
    console.error("Resubmit registration error:", error.message);

    return res.status(500).json({
      message: "Server error",
    });
  }
});


router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    // Existing accounts without status are treated as approved
    const accountStatus = user.status || "approved";

    // Block accounts that are not approved
    if (accountStatus !== "approved") {
      const messages = {
        pending_review: "Your account is waiting for admin approval.",
        needs_changes: user.statusMessage || "Please update your registration details.",
        rejected: user.statusMessage || "Your registration has been rejected.",
        suspended: user.statusMessage || "Your account has been suspended.",
      };

      return res.status(403).json({
        status: accountStatus,
        message: messages[accountStatus] || "Your account is not approved.",
        statusMessage: user.statusMessage || "",
        role: user.role,
      });
    }

    // Generate JWT only for approved users
   const token = jwt.sign(
  {
    userId: user._id,
    tokenVersion: user.tokenVersion || 0,
  },
  process.env.JWT_SECRET,
  { expiresIn: "7d" }
);

    return res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: accountStatus,
        statusMessage: user.statusMessage || "",
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      message: "Server error",
    });
  }
});



router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("-password");

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status || "approved",
        statusMessage: user.statusMessage || "",
      },
    });
  } catch (error) {
    console.error("Get current user error:", error.message);

    return res.status(500).json({
      message: "Server error",
    });
  }
});


router.post("/logout", authMiddleware, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.userId, {
      $inc: { tokenVersion: 1 },
    });

    return res.status(200).json({
      message: "Logged out successfully. Please log in again.",
    });
  } catch (error) {
    console.error("Logout error:", error.message);

    return res.status(500).json({
      message: "Server error during logout",
    });
  }
});



router.delete("/delete-account", authMiddleware, async (req, res) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({
        message: "Password confirmation is required",
      });
    }

    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(403).json({
        message: "Incorrect password",
      });
    }
    await Message.deleteMany({
  $or: [
    { sender: user._id },
    { recipient: user._id },
  ],
});

await Job.deleteMany({ postedBy: user._id });

await ChatRateLimit.deleteMany({ userId: user._id });


    // Delete the user's profile
    await Profile.deleteOne({ userId: user._id });

    // Delete the user account
    await User.deleteOne({ _id: user._id });

    return res.status(200).json({
      message: "Account deleted successfully",
    });
  } catch (error) {
    console.error("Account deletion error:", error.message);

    return res.status(500).json({
      message: "Server error during account deletion",
    });
  }
});



module.exports = router;