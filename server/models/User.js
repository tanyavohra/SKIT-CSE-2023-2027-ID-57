
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: ["student", "alumni", "faculty", "admin"],
      required: true,
      default: "student",
    },

    // Account approval status
    status: {
      type: String,
      enum: [
        "pending_review",
        "needs_changes",
        "approved",
        "rejected",
        "suspended",
      ],
    },

    // Admin review message
    statusMessage: {
      type: String,
      default: "",
      trim: true,
    },
    // JWT token version for session invalidation
tokenVersion: {
  type: Number,
  default: 0,
},

    // Student details
    studentId: {
      type: String,
      trim: true,
    },

    program: {
      type: String,
      trim: true,
    },

    branch: {
      type: String,
      trim: true,
    },

    batchYear: {
      type: Number,
    },

    // Alumni details
    graduationYear: {
      type: Number,
    },

    // Faculty details
    alumniId: {
      type: String,
      trim: true,
    },

    department: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);
