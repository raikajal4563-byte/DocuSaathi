// routes/verifyRoutes.js
const express = require("express");
const router = express.Router();

const { upload } = require("../controllers/uploadConfig");
const { verifyDocuments } = require("../controllers/verifyController");

// POST /api/verify
// Accepts multiple files under the field name "documents".
router.post("/verify", upload.array("documents", 10), verifyDocuments);

module.exports = router;
