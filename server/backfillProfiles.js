
const mongoose = require("mongoose");
const User = require("./models/User");
const Profile = require("./models/Profile");
require("dotenv").config();

const backfillProfiles = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected");

    const approvedUsers = await User.find({
      status: "approved",
    });

    let createdCount = 0;
    let existingCount = 0;

    for (const user of approvedUsers) {
      const existingProfile = await Profile.findOne({
        userId: user._id,
      });

      if (existingProfile) {
        existingCount++;
        continue;
      }

      await Profile.create({
        userId: user._id,
        branch: user.branch,
        graduationYear:
          user.role === "student"
            ? user.batchYear
            : user.graduationYear,
        department: user.department,
      });

      createdCount++;
    }

    console.log("Backfill completed");
    console.log("Approved users:", approvedUsers.length);
    console.log("Profiles created:", createdCount);
    console.log("Profiles already existed:", existingCount);
  } catch (error) {
    console.error("Backfill error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

backfillProfiles();
