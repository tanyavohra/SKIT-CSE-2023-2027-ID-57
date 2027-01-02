// Used only by scripts/smoke-test.js: pretends the MongoDB connection succeeds,
// so the server can boot in CI without a real database.
const mongoose = require("mongoose");
mongoose.connect = () => Promise.resolve();
