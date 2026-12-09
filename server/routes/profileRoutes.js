const express = require("express");
const mongoose = require("mongoose");
const Profile = require("../models/Profile");
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");

const router = express.Router();

const normalize = (value) => String(value || "").trim().toLocaleLowerCase();

function scoreMatch(student, alumni) {
  const reasons = [];
  let score = 0;
  let availableWeight = 0;

  const termSet = (values) => new Set((values || []).map(normalize).filter(Boolean));
  const overlapScore = (first, second) => {
    const a = termSet(first);
    const b = termSet(second);
    if (!a.size || !b.size) return null;
    return [...a].filter((value) => b.has(value)).length / new Set([...a, ...b]).size;
  };
  const addOverlap = (first, second, weight, label) => {
    const similarity = overlapScore(first, second);
    if (similarity === null) return;
    availableWeight += weight;
    score += similarity * weight;
    const shared = [...termSet(first)].filter((value) => termSet(second).has(value));
    if (shared.length) reasons.push(`${label}: ${shared.slice(0, 4).join(", ")}`);
  };

  if (student.branch && alumni.branch) {
    availableWeight += 20;
    if (normalize(student.branch) === normalize(alumni.branch)) {
      score += 20;
      reasons.push("Same branch");
    }
  }

  if (Number.isFinite(student.graduationYear) && Number.isFinite(alumni.graduationYear)) {
    availableWeight += 10;
    const yearsApart = Math.abs(student.graduationYear - alumni.graduationYear);
    const points = yearsApart === 0 ? 10 : yearsApart <= 1 ? 7.5 : yearsApart <= 2 ? 5 : yearsApart <= 3 ? 2.5 : 0;
    score += points;
    if (yearsApart <= 3) reasons.push(`${yearsApart === 0 ? "Same" : `${yearsApart} year${yearsApart === 1 ? "" : "s"} apart`} graduation year`);
  }

  addOverlap(student.skills, alumni.skills, 25, "Shared skills");
  addOverlap(student.interests, alumni.interests, 15, "Shared interests");
  addOverlap(
    student.careerGoals,
    [...(alumni.interests || []), alumni.careerDomain, alumni.currentRole],
    15,
    "Career goal overlap"
  );
  addOverlap(
    [student.jobPreference],
    [alumni.careerDomain, alumni.currentRole],
    10,
    "Career preference overlap"
  );
  if (student.experienceLevel && Number.isFinite(alumni.yearsOfExperience)) {
    availableWeight += 5;
    const experiencePoints = alumni.yearsOfExperience >= 5 ? 5 : alumni.yearsOfExperience >= 2 ? 3 : 1;
    score += experiencePoints;
  }

  if (student.location && alumni.location) {
    availableWeight += 5;
    const studentCity = normalize(student.location).split(",")[0];
    const alumniCity = normalize(alumni.location).split(",")[0];
    if (studentCity === alumniCity) {
      score += 5;
      reasons.push("Same location");
    }
  }

  /*
   * The optional profile fields above are normalized by available weight so
   * missing data does not penalize a student. Keep both rankers aligned on
    * branch, cohort, location, skills, interests, goals, and career direction.
   */
  return { score: availableWeight ? Math.round((score / availableWeight) * 100) : 0, reasons };
}


/* ------------------------------ Search helpers ------------------------------ */

const MAX_FILTER_LENGTH = 100;
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toRegex = (value) => new RegExp(escapeRegex(value), "i");
const readParam = (value) => (typeof value === "string" ? value.trim() : "");

/* GET /api/profile/directory
   Search people by name and narrow them down like LinkedIn.

   Query params (all optional):
     search     free text: name, company, role, city, branch, college, skills
     education  matches college or branch
     company    matches current company
     city       matches location
     role       alumni (default) | student | all
     page, limit
*/
router.get("/directory", authMiddleware, async (req, res) => {
  try {
    const search = readParam(req.query.search);
    const education = readParam(req.query.education);
    const company = readParam(req.query.company);
    const city = readParam(req.query.city);
    const role = ["alumni", "student", "all"].includes(req.query.role)
      ? req.query.role
      : "alumni";

    // Prevent excessively long search queries
    if ([search, education, company, city].some((v) => v.length > MAX_FILTER_LENGTH)) {
      return res.status(400).json({
        message: "Search query is too long",
      });
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, parseInt(req.query.limit, 10) || 10)
    );

    // Who can appear in the results (never the person searching)
   const userFilter = {
  _id: { $ne: req.userId },
  $or: [
    { status: "approved" },
    { status: { $exists: false } },
  ],
};

if (role !== "all") {
  userFilter.role = role;
}

    const users = await User.find(userFilter).select("_id");
    const conditions = [{ userId: { $in: users.map((user) => user._id) } }];

    // Free-text search: name (on the User) or any searchable profile field
    if (search) {
      const regex = toRegex(search);
      const matchingByName = await User.find({
        ...userFilter,
        fullName: regex,
      }).select("_id");

      conditions.push({
        $or: [
          { userId: { $in: matchingByName.map((user) => user._id) } },
          { currentCompany: regex },
          { currentRole: regex },
          { location: regex },
          { branch: regex },
          { college: regex },
          { skills: regex },
        ],
      });
    }

    // Filters (each one narrows the results further)
    if (education) {
      const regex = toRegex(education);
      conditions.push({ $or: [{ college: regex }, { branch: regex }] });
    }
    if (company) conditions.push({ currentCompany: toRegex(company) });
    if (city) conditions.push({ location: toRegex(city) });

    const profileFilter = { $and: conditions };

    const [profiles, total] = await Promise.all([
      Profile.find(profileFilter)  
.select(
  "userId bio graduationYear branch college currentCompany currentRole location skills interests careerDomain alumniType isOpenToMentoring yearsOfExperience linkedin profilePicture visibility"
)

        .populate("userId", "fullName role")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Profile.countDocuments(profileFilter),
    ]);
    const safeProfiles = profiles.map((profile) => {
  const visibility = profile.visibility || {};

  if ((visibility.linkedin || "private") !== "public") {
    delete profile.linkedin;
  }

  if ((visibility.isOpenToMentoring || "private") !== "public") {
    delete profile.isOpenToMentoring;
  }

  delete profile.visibility;

  return profile;
});

    return res.status(200).json({
      message: "Alumni directory fetched successfully",
     alumni: safeProfiles,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Alumni directory error:", error.message);

    return res.status(500).json({
      message: "Server error while fetching alumni directory",
    });
  }
});

// GET /api/profile/recommendations — explainable student-to-alumni matches
router.get("/recommendations", authMiddleware, async (req, res) => {
  try {
    const currentUser = await User.findById(req.userId).select("role").lean();
    if (!currentUser || currentUser.role !== "student") {
      return res.status(403).json({ message: "Alumni recommendations are available to student accounts." });
    }

    const student = await Profile.findOne({ userId: req.userId })
      .select("graduationYear branch location skills interests careerGoals experienceLevel jobPreference")
      .lean();
    if (!student) return res.status(404).json({ message: "Complete your profile to get alumni recommendations." });

   const alumniIds = await User.find({
  role: "alumni",
  _id: { $ne: req.userId },
  $or: [
    { status: "approved" },
    { status: { $exists: false } },
  ],
}).distinct("_id");


   const profiles = await Profile.find({
  userId: { $in: alumniIds },
  isOpenToMentoring: true,
  "visibility.isOpenToMentoring": "public",
})
  .select(
    "userId bio graduationYear branch college currentCompany currentRole location skills interests careerDomain yearsOfExperience isOpenToMentoring profilePicture"
  )
  .populate("userId", "fullName role")
  .lean();

    let recommendations;
    let matchingMethod = "fallback";
    const serviceUrl = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";
    const serviceToken = process.env.AI_SERVICE_TOKEN;
    if (serviceToken) {
      try {
        const response = await fetch(`${serviceUrl.replace(/\/$/, "")}/match`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Internal-Token": serviceToken,
          },
          body: JSON.stringify({
            student: {
              id: "student",
              skills: student.skills || [],
              interests: student.interests || [],
              careerGoals: student.careerGoals || [],
              branch: student.branch || "",
              graduationYear: student.graduationYear ?? null,
              location: student.location || "",
              experienceLevel: student.experienceLevel || "",
              jobPreference: student.jobPreference || "",
            },
            alumni: profiles.map((profile, index) => ({
              id: `candidate-${index}`,
              skills: profile.skills || [],
              interests: profile.interests || [],
              branch: profile.branch || "",
              graduationYear: profile.graduationYear ?? null,
              location: profile.location || "",
              careerDomain: profile.careerDomain || "",
              currentRole: profile.currentRole || "",
              yearsOfExperience: profile.yearsOfExperience ?? null,
              isOpenToMentoring: profile.isOpenToMentoring === true,
            })),
          }),
          // The AI service loads the sentence-transformer model on its first
          // request. Allow enough time for a cold start/model download instead
          // of dropping into local scoring after 25 seconds.
          signal: AbortSignal.timeout(120000),
        });

        const result = await response.json().catch(() => ({}));
        if (response.ok && Array.isArray(result.matches)) {
          matchingMethod = "semantic";
          const profilesByMatchId = new Map(
            profiles.map((profile, index) => [`candidate-${index}`, profile])
          );
          recommendations = result.matches
            .map((match) => {
              const profile = profilesByMatchId.get(String(match.id));
              if (!profile || profile.isOpenToMentoring !== true) return null;
              return {
                ...profile,
                matchScore: match.matchScore,
                matchReasons: Array.isArray(match.matchReasons) ? match.matchReasons : [],
              };
            })
            .filter(Boolean)
            .slice(0, 20);
        } else {
          const detail = typeof result.detail === "string"
            ? result.detail.replace(/[\r\n]/g, " ").slice(0, 200)
            : "No error detail returned.";
          console.warn(
            `AI mentor matching returned HTTP ${response.status} (${detail}); using local scoring.`
          );
        }
      } catch (error) {
        console.warn(
          `AI mentor matching unavailable (${error.name}: ${error.message}); using local scoring.`
        );
      }
    }

    if (!recommendations) {
      recommendations = profiles
        .filter((profile) => profile.isOpenToMentoring === true)
        .map((profile) => ({ profile, ...scoreMatch(student, profile) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 20)
        .map(({ profile, score, reasons }) => ({ ...profile, matchScore: score, matchReasons: reasons }));
    }

    return res.status(200).json({ recommendations, matchingMethod });
  } catch (error) {
    console.error("Alumni recommendations error:", error.message);
    return res.status(500).json({ message: "Server error while finding alumni recommendations." });
  }
});

/* GET /api/profile/user/:id
*/

router.get("/user/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const user = await User.findById(req.params.id)
      .select("fullName role branch batchYear graduationYear department")
      .lean();

    if (!user) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const profile = await Profile.findOne({
      userId: user._id,
    }).lean();

    const publicFields = [
  "branch",
  "graduationYear",
  "batchYear",
  "department",
  "bio",
  "skills",
  "interests",
  "currentRole",
  "currentCompany",
  "careerDomain",
  "profilePicture",
];

    const safeProfile = {};

    publicFields.forEach((field) => {
      const value = profile?.[field] ?? user[field];

      if (value !== undefined && value !== null) {
        safeProfile[field] = value;
      }
    });
    // Show LinkedIn only when its visibility is public
if (profile?.visibility?.linkedin === "public") {
  safeProfile.linkedin = profile.linkedin;
}

    return res.status(200).json({
      user: {
        id: user._id,
        fullName: user.fullName,
        role: user.role,
      },
      profile: safeProfile,
    });
  } catch (error) {
    console.error("Get user profile error:", error.message);

    return res.status(500).json({
      message: "Server error",
    });
  }
});






// Get current user's profile and account information

router.get("/", authMiddleware, async (req, res) => {
  try {
    const [user, profile] = await Promise.all([
      User.findById(req.userId).select(
        "fullName email role branch batchYear graduationYear department"
      ),
      Profile.findOne({ userId: req.userId }),
    ]);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const userData = user.toObject();

    return res.status(200).json({
      user: {
        ...userData,
        year: user.batchYear ?? user.graduationYear ?? null,
      },
      profile: profile || {},
    });
  } catch (error) {
    console.error("Get profile error:", error.message);

    return res.status(500).json({
      message: "Server error",
    });
  }
});


// Create or update current user's profile

// Create or update current user's profile
router.put("/", authMiddleware, async (req, res) => {
  try {
    const {
      fullName,
      phone,
      bio,
      graduationYear,
      branch,
      college,
      currentCompany,
      currentRole,
      location,
      skills,
      interests,
      linkedin,
      profilePicture,
      experienceLevel,
      jobPreference,
      projects,
      resumeLink,
      cgpa,
      backlogs,
      certifications,
      achievements,
      extracurricularActivities,
      careerDomain,
      alumniType,
      menteesServed,
      isOpenToMentoring,
      yearsOfExperience,
      higherEducation,
      previousBranches,
      foundedStartups,
      patents,
      publications,
      awards,
    } = req.body;

    // Validate updated account name
    if (
      Object.prototype.hasOwnProperty.call(req.body, "fullName") &&
      (typeof fullName !== "string" || !fullName.trim())
    ) {
      return res.status(400).json({
        message: "Full name cannot be empty",
      });
    }

    // Validate profile visibility settings
if (Object.prototype.hasOwnProperty.call(req.body, "visibility")) {
  const visibility = req.body.visibility;

  const allowedVisibilityFields = [
    "resumeLink",
    "linkedin",
    "backlogs",
    "extracurricularActivities",
    "isOpenToMentoring",
  ];

  const allowedVisibilityValues = [
    "private",
    "connections",
    "public",
  ];

  if (
    !visibility ||
    typeof visibility !== "object" ||
    Array.isArray(visibility)
  ) {
    return res.status(400).json({
      message: "Visibility must be an object",
    });
  }

  for (const [field, value] of Object.entries(visibility)) {
    if (
      !allowedVisibilityFields.includes(field) ||
      !allowedVisibilityValues.includes(value)
    ) {
      return res.status(400).json({
        message: `Invalid visibility setting for ${field}`,
      });
    }
  }
}
    
    const allowedFields = [
      "phone",
      "bio",
      "graduationYear",
      "branch",
      "college",
      "currentCompany",
      "currentRole",
      "location",
      "skills",
      "interests",
      "linkedin",
      "profilePicture",
      "experienceLevel",
      "jobPreference",
      "projects",
      "resumeLink",
      "cgpa",
      "backlogs",
      "certifications",
      "achievements",
      "extracurricularActivities",
      "careerDomain",
      "alumniType",
      "menteesServed",
      "isOpenToMentoring",
      "yearsOfExperience",
      "higherEducation",
      "previousBranches",
      "foundedStartups",
      "patents",
      "publications",
      "awards",
      "department",
"designation",
"careerGoals",
"visibility",
    ];



    const profileUpdates = {};

    allowedFields.forEach((field) => {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        profileUpdates[field] = req.body[field];
      }
    });

    // Save profile information
    const profile = await Profile.findOneAndUpdate(
      { userId: req.userId },
      {
        $set: {
          ...profileUpdates,
          userId: req.userId,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    // Update account name in User collection
    let user;

    if (Object.prototype.hasOwnProperty.call(req.body, "fullName")) {
      user = await User.findByIdAndUpdate(
        req.userId,
        {
          $set: {
            fullName: fullName.trim(),
          },
        },
        {
          new: true,
          runValidators: true,
        }
      ).select("fullName email role");

      if (!user) {
        return res.status(404).json({
          message: "User not found",
        });
      }
    } else {
      user = await User.findById(req.userId).select(
        "fullName email role"
      );
    }

    return res.status(200).json({
      message: "Profile updated successfully",
      user,
      profile,
    });
  } catch (error) {
    console.error("Update profile error:", error);

    return res.status(
      error.name === "ValidationError" || error.name === "CastError"
        ? 400
        : 500
    ).json({
      message:
        error.name === "ValidationError" || error.name === "CastError"
          ? error.message
          : "Server error while updating profile",
    });
  }
});


module.exports = router;
