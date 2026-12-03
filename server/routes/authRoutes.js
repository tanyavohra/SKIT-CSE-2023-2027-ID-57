const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Register user
router.post("/register", async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      role,
      studentId,
      program,
      branch,
      batchYear,
      graduationYear,
      alumniId,
      department,
    } = req.body;

    const errors = {};

    // Common validation
    if (!fullName?.trim()) {
      errors.fullName = "Full name is required";
    }

    if (!email?.trim()) {
      errors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Enter a valid email address";
    }

    if (!password) {
      errors.password = "Password is required";
    } else if (password.length < 6) {
      errors.password = "Password must be at least 6 characters";
    }

    if (!role || !["student", "alumni", "faculty"].includes(role)) {
      errors.role = "Select a valid registration role";
    }

    // Student validation
    if (role === "student") {
      if (!studentId?.trim()) errors.studentId = "Student ID is required";
      if (!program?.trim()) errors.program = "Program is required";
      if (!branch?.trim()) errors.branch = "Branch is required";

      if (!batchYear || !Number.isInteger(Number(batchYear))) {
        errors.batchYear = "Valid batch year is required";
      }
    }

    // Alumni validation
    if (role === "alumni") {
      if (!graduationYear || !Number.isInteger(Number(graduationYear))) {
        errors.graduationYear = "Valid graduation year is required";
      }
    }

    // Faculty validation
    if (role === "faculty") {
      if (!alumniId?.trim()) errors.alumniId = "Faculty ID is required";
      if (!program?.trim()) errors.program = "Program is required";
      if (!branch?.trim()) errors.branch = "Branch is required";
      if (!department?.trim()) {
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

      ...(role === "student" && {
        studentId,
        program,
        branch,
        batchYear: Number(batchYear),
      }),

      ...(role === "alumni" && {
        graduationYear: Number(graduationYear),
      }),

      ...(role === "faculty" && {
        alumniId,
        program,
        branch,
        department,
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
        statusMessage: user.statusMessage,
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
      });
    }

    // Generate JWT only for approved users
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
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




module.exports = router;