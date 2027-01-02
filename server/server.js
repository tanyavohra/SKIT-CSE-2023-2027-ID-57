const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const mongoose = require("mongoose");
const authRoutes = require("./routes/authRoutes");
const profileRoutes = require("./routes/profileRoutes");
const jobRoutes = require("./routes/jobRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");
const http = require("http");
const { initSocket } = require("./socket");
const messageRoutes = require("./routes/messageRoutes");
const connectionRoutes = require("./routes/connectionRoutes");
const adminRoutes = require("./routes/adminRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
require("dotenv").config();

const app = express();

// Render (like most hosts) puts a reverse proxy in front of the app. Trust that one hop so
// req.ip, and therefore rate limiting, sees the real visitor instead of the proxy.
app.set("trust proxy", 1);

// Secure HTTP headers. Cross-origin resource sharing stays allowed here because the
// client is served from a different origin than this API.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

// Health check for Render. Registered before everything else so it always answers fast.
app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});

// Only the real client may call this API from a browser. Set CLIENT_URL on the server
// (for example https://your-client.onrender.com, no trailing slash). Requests with no
// Origin header (health checks, curl, server-to-server) are not affected by CORS.
const allowedOrigin = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
app.use(cors({
    origin(origin, callback) {
        callback(null, !origin || origin === allowedOrigin);
    },
}));

app.use(express.json({ limit: "12kb" }));

// Rate limiting for the endpoints attackers target first.
const tooMany = (message) => ({ message });
const limiterDefaults = { standardHeaders: "draft-8", legacyHeaders: false };

// Failed logins only (successful ones are not counted). Keyed by IP + email so one person
// guessing a password is slowed down without locking out a whole campus sharing one IP.
const loginPerAccountLimiter = rateLimit({
    ...limiterDefaults,
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) =>
        `${ipKeyGenerator(req.ip)}|${String(req.body?.email || "").trim().toLowerCase()}`,
    message: tooMany("Too many login attempts. Please try again in 15 minutes."),
});

// Broad cap on failed logins from a single IP, against many different email guesses.
const loginPerIpLimiter = rateLimit({
    ...limiterDefaults,
    windowMs: 15 * 60 * 1000,
    limit: 100,
    skipSuccessfulRequests: true,
    message: tooMany("Too many login attempts. Please try again later."),
});

const signupLimiter = rateLimit({
    ...limiterDefaults,
    windowMs: 60 * 60 * 1000,
    limit: 20,
    message: tooMany("Too many sign-up requests. Please try again later."),
});

app.use("/api/auth/login", loginPerIpLimiter, loginPerAccountLimiter);
app.use("/api/auth/register", signupLimiter);
app.use("/api/auth/resubmit", signupLimiter);

app.use("/api/messages", messageRoutes);
app.use("/api/connections", connectionRoutes);

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);

// Test route

app.get("/", (req, res) => {
    res.send("Alumni Connect Backend is running!");
});

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("MongoDB connected successfully");

        const PORT = process.env.PORT || 5000;

        const httpServer = http.createServer(app);
	const io = initSocket(httpServer);

	app.set("io", io);

	httpServer.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });
    })
    .catch((error) => {
        console.error("MongoDB connection failed:", error.message);
    });
