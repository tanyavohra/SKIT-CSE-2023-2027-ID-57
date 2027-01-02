
const express = require("express");
const mongoose = require("mongoose");
const authMiddleware = require("../middleware/authMiddleware");
const Connection = require("../models/Connection");
const User = require("../models/User");
const Notification = require("../models/Notification");

const router = express.Router();

// Keep both user IDs in a consistent order.
function getPair(id1, id2) {
  return [String(id1), String(id2)].sort();
}

function isParticipant(connection, userId) {
  return (
    String(connection.user1) === String(userId) ||
    String(connection.user2) === String(userId)
  );
}

// Get connection status with another user.
router.get("/status/:userId", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = getPair(req.userId, userId);
    const connection = await Connection.findOne({ user1, user2 });

    if (!connection) {
      return res.json({ status: "none" });
    }

    if (connection.status === "blocked") {
      return res.json({
        status:
          String(connection.blockedBy) === String(req.userId)
            ? "blocked"
            : "blocked_by_other",
      });
    }

    if (connection.status === "accepted") {
      return res.json({ status: "connected" });
    }

    return res.json({
      status:
        String(connection.requestedBy) === String(req.userId)
          ? "pending_sent"
          : "pending_received",
    });
  } catch (error) {
    console.error("Get connection status error:", error.message);
    res.status(500).json({ message: "Could not get connection status" });
  }
});

// Count a user's accepted connections.
router.get("/count/:userId", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const count = await Connection.countDocuments({
      $or: [{ user1: userId }, { user2: userId }],
      status: "accepted",
    });

    res.json({ count });
  } catch (error) {
    console.error("Get connections count error:", error.message);
    res.status(500).json({ message: "Could not get connections count" });
  }
});

// Send a connection request.
router.post("/:userId/request", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (!(await User.exists({ _id: userId }))) {
      return res.status(404).json({ message: "User not found" });
    }

    const [user1, user2] = getPair(req.userId, userId);
    const existing = await Connection.findOne({ user1, user2 });

    if (existing) {
      if (existing.status === "blocked") {
        return res.status(403).json({ message: "This connection is blocked" });
      }
      if (existing.status === "accepted") {
        return res.status(409).json({ message: "Already connected" });
      }
      return res.status(409).json({ message: "A connection request already exists" });
    }

    await Connection.create({
      user1,
      user2,
      requestedBy: req.userId,
      status: "pending",
    });

// Create and deliver a connection request notification.
try {
  const notification = await Notification.create({
    recipient: userId,
    sender: req.userId,
    type: "connection_request",
    title: "New connection request",
    message: "Someone sent you a connection request.",
    link: "/directory",
  });

  req.app.get("io")
    ?.to(`user:${userId}`)
    .emit("notification:new", notification.toJSON());
} catch (notificationError) {
  console.error(
    "Connection request notification failed:",
    notificationError.message
  );
}
    res.status(201).json({ message: "Connection request sent" });
  } catch (error) {
    console.error("Send connection request error:", error.message);
    res.status(500).json({ message: "Could not send connection request" });
  }
});

// Cancel a request sent by the logged-in user.
router.delete("/:userId/request", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = getPair(req.userId, userId);
    const result = await Connection.deleteOne({
      user1,
      user2,
      status: "pending",
      requestedBy: req.userId,
    });

    if (!result.deletedCount) {
      return res.status(404).json({ message: "Pending request not found" });
    }

    res.json({ message: "Connection request cancelled" });
  } catch (error) {
    console.error("Cancel connection request error:", error.message);
    res.status(500).json({ message: "Could not cancel connection request" });
  }
});

// Accept a request sent by the other user.
router.post("/:userId/accept", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = getPair(req.userId, userId);
    const connection = await Connection.findOneAndUpdate(
      {
        user1,
        user2,
        status: "pending",
        requestedBy: { $ne: req.userId },
      },
      { $set: { status: "accepted" } },
      { new: true }
    );

    if (!connection) {
      return res.status(404).json({ message: "Received request not found" });
    }

// Notify the person who originally sent the request.
try {
  const notification = await Notification.create({
    recipient: connection.requestedBy,
    sender: req.userId,
    type: "connection_accepted",
    title: "Connection request accepted",
    message: "Your connection request was accepted.",
    link: "/directory",
  });

  req.app.get("io")
    ?.to(`user:${connection.requestedBy}`)
    .emit("notification:new", notification.toJSON());
} catch (notificationError) {
  console.error(
    "Connection accepted notification failed:",
    notificationError.message
  );
}

    res.json({ message: "Connection request accepted" });
  } catch (error) {
    console.error("Accept connection request error:", error.message);
    res.status(500).json({ message: "Could not accept connection request" });
  }
});

// Decline a request sent by the other user.
router.post("/:userId/decline", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = getPair(req.userId, userId);
    const result = await Connection.deleteOne({
      user1,
      user2,
      status: "pending",
      requestedBy: { $ne: req.userId },
    });

    if (!result.deletedCount) {
      return res.status(404).json({ message: "Received request not found" });
    }

    res.json({ message: "Connection request declined" });
  } catch (error) {
    console.error("Decline connection request error:", error.message);
    res.status(500).json({ message: "Could not decline connection request" });
  }
});

// Disconnect two users.
router.delete("/:userId", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = getPair(req.userId, userId);
    const result = await Connection.deleteOne({
      user1,
      user2,
      status: "accepted",
    });

    if (!result.deletedCount) {
      return res.status(404).json({ message: "Connection not found" });
    }

    res.json({ message: "Disconnected successfully" });
  } catch (error) {
    console.error("Disconnect error:", error.message);
    res.status(500).json({ message: "Could not disconnect" });
  }
});

// Block another user and remove any existing connection.
router.post("/:userId/block", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (!(await User.exists({ _id: userId }))) {
      return res.status(404).json({ message: "User not found" });
    }

    const [user1, user2] = getPair(req.userId, userId);

    const existing = await Connection.findOne({ user1, user2 });

    // Prevent the blocked person from taking over someone else's block.
    if (
      existing &&
      existing.status === "blocked" &&
      String(existing.blockedBy) !== String(req.userId)
    ) {
      return res.status(403).json({
        message: "You cannot override a block placed by the other user",
      });
    }

    await Connection.findOneAndUpdate(
      { user1, user2 },
      {
        $set: {
          status: "blocked",
          requestedBy: req.userId,
          blockedBy: req.userId,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    res.json({ message: "User blocked successfully" });
  } catch (error) {
    console.error("Block user error:", error.message);
    res.status(500).json({ message: "Could not block user" });
  }
});

// Only the user who blocked someone can unblock them.
router.delete("/:userId/block", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId) || userId === String(req.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = getPair(req.userId, userId);
    const result = await Connection.deleteOne({
      user1,
      user2,
      status: "blocked",
      blockedBy: req.userId,
    });

    if (!result.deletedCount) {
      return res.status(404).json({ message: "Blocked user not found" });
    }

    res.json({ message: "User unblocked successfully" });
  } catch (error) {
    console.error("Unblock user error:", error.message);
    res.status(500).json({ message: "Could not unblock user" });
  }
});

module.exports = router;
