
const express = require("express");
const mongoose = require("mongoose");
const authMiddleware = require("../middleware/authMiddleware");
const Message = require("../models/Message");
const Connection = require("../models/Connection");

const router = express.Router();

// Inbox: show conversations only with accepted connections.
router.get("/conversations", authMiddleware, async (req, res) => {
  try {
    const me = new mongoose.Types.ObjectId(req.userId);

    const acceptedConnections = await Connection.find({
      $or: [{ user1: me }, { user2: me }],
      status: "accepted",
    }).select("user1 user2");

    const connectedUserIds = acceptedConnections.map((connection) =>
      String(connection.user1) === String(me)
        ? connection.user2
        : connection.user1
    );

    if (connectedUserIds.length === 0) {
      return res.json({ conversations: [] });
    }

    const conversations = await Message.aggregate([
      {
        $match: {
          $or: [
            { sender: me, recipient: { $in: connectedUserIds } },
            { recipient: me, sender: { $in: connectedUserIds } },
          ],
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: {
            $cond: [
              { $eq: ["$sender", me] },
              "$recipient",
              "$sender",
            ],
          },
          lastMessage: { $first: "$$ROOT" },
          unread: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$recipient", me] },
                    { $eq: ["$readAt", null] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { "lastMessage.createdAt": -1 } },
      { $limit: 50 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: 0,
          user: { _id: 1, fullName: 1, role: 1 },
          lastMessage: { text: 1, createdAt: 1, sender: 1 },
          unread: 1,
        },
      },
    ]);

    res.json({ conversations });
  } catch (err) {
    console.error("Get conversations error:", err.message);
    res.status(500).json({ message: "Could not load conversations" });
  }
});

// History with an accepted connection only.
router.get("/:userId", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;

    if (
      !mongoose.isValidObjectId(userId) ||
      String(userId) === String(req.userId)
    ) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = [
      String(req.userId),
      String(userId),
    ].sort();

    const connection = await Connection.exists({
      user1,
      user2,
      status: "accepted",
    });

    if (!connection) {
      return res.status(403).json({
        message: "You can view messages only with accepted connections",
      });
    }

    const parsedLimit = parseInt(req.query.limit, 10);
    const limit = Math.min(
      Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 30,
      100
    );

    const filter = {
      $or: [
        { sender: req.userId, recipient: userId },
        { sender: userId, recipient: req.userId },
      ],
    };

    if (req.query.before) {
      const before = new Date(req.query.before);

      if (Number.isNaN(before.getTime())) {
        return res.status(400).json({ message: "Invalid before date" });
      }

      filter.createdAt = { $lt: before };
    }

    const messages = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit);

    await Message.updateMany(
      {
        sender: userId,
        recipient: req.userId,
        readAt: null,
      },
      { readAt: new Date() }
    );

    res.json({ messages: messages.reverse() });
  } catch (err) {
    console.error("Get messages error:", err.message);
    res.status(500).json({ message: "Could not load messages" });
  }
});

module.exports = router;
