
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const User = require("./models/User");
const Message = require("./models/Message");
const Connection = require("./models/Connection");
const Notification = require("./models/Notification");

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
    },
  });

  // Authenticate every Socket.IO connection using JWT.
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = String(decoded.userId);

      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    // Private room for each user.
    socket.join(`user:${socket.userId}`);

    socket.on("message:send", async ({ to, text } = {}, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};

      try {
        const body = typeof text === "string" ? text.trim() : "";

        if (!body || body.length > 2000) {
          return reply({
            ok: false,
            message: "Message must be 1-2000 characters",
          });
        }

        if (
          !mongoose.isValidObjectId(to) ||
          String(to) === socket.userId
        ) {
          return reply({ ok: false, message: "Invalid recipient" });
        }

        if (!(await User.exists({ _id: to }))) {
          return reply({ ok: false, message: "User not found" });
        }

        // Only accepted connections can exchange messages.
        const [user1, user2] = [socket.userId, String(to)].sort();

        const connection = await Connection.exists({
          user1,
          user2,
          status: "accepted",
        });

        if (!connection) {
          return reply({
            ok: false,
            message: "You can message only accepted connections",
          });
        }

        // Save the message.
        const msg = await Message.create({
          sender: socket.userId,
          recipient: to,
          text: body,
        });

        const payload = msg.toJSON();

        // Save a notification for the recipient.
        let notificationPayload = null;

        try {
          const notification = await Notification.create({
            recipient: to,
            sender: socket.userId,
            type: "message",
            title: "New message",
            message: "You received a new message.",
            link: "/messages",
          });

          notificationPayload = notification.toJSON();

          io.to(`user:${to}`).emit(
            "notification:new",
            notificationPayload
          );
        } catch (notificationError) {
          console.error(
            "Message notification creation failed:",
            notificationError.message
          );
        }

        // Deliver the message to the recipient and sender's other sessions.
        io.to(`user:${to}`).emit("message:new", payload);
        socket.to(`user:${socket.userId}`).emit("message:new", payload);

        reply({
          ok: true,
          message: payload,
          notification: notificationPayload,
        });
      } catch (err) {
        console.error("message:send failed:", err.message);

        reply({
          ok: false,
          message: "Could not send message",
        });
      }
    });
  });

  return io;
}

module.exports = { initSocket };
