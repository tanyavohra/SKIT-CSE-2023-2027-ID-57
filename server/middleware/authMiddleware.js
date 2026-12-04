
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const token = authHeader.split(" ")[1];

    let decoded;

    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      return res.status(401).json({
        message: "Invalid or expired token",
      });
    }

  const user = await User.findById(decoded.userId)
  .select("status statusMessage tokenVersion");

    if (!user) {
      return res.status(401).json({
        message: "Account no longer exists",
      });
    }
    const currentTokenVersion = user.tokenVersion || 0;
const tokenVersion = decoded.tokenVersion ?? 0;

if (tokenVersion !== currentTokenVersion) {
  return res.status(401).json({
    message: "Session expired. Please log in again.",
  });
}

    const accountStatus = user.status || "approved";

    if (accountStatus !== "approved") {
      return res.status(403).json({
        status: accountStatus,
        message: user.statusMessage || "Your account is not approved.",
      });
    }

    req.userId = decoded.userId;
    next();
  } catch (error) {
    console.error("Authentication middleware error:", error.message);

    return res.status(500).json({
      message: "Server error during authentication",
    });
  }
};

module.exports = authMiddleware;
