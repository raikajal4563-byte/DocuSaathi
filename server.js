// server.js
// DocuSaathi backend entry point.
// Receives uploaded documents via /api/verify. No OCR/AI wired in yet.

const express = require("express");
const cors = require("cors");

const verifyRoutes = require("./routes/verifyRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

// ---------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------
app.use(cors()); // allows the frontend (served from a different origin/port) to call this API
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------
app.get("/", (req, res) => {
  res.json({ status: "ok", message: "DocuSaathi backend is running." });
});

app.use("/api", verifyRoutes);

// ---------------------------------------------------------------------
// 404 handler — must come after all valid routes
// ---------------------------------------------------------------------
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

// ---------------------------------------------------------------------
// Centralized error handler
// Catches Multer errors (file too large, bad file type, etc.) and any
// other errors passed via next(err).
// ---------------------------------------------------------------------
app.use((err, req, res, next) => {
  console.error("Server error:", err.message);

  if (err.name === "MulterError") {
    return res.status(400).json({
      status: "error",
      message: `Upload error: ${err.message}`
    });
  }

  if (err.message && err.message.startsWith("Unsupported file type")) {
    return res.status(400).json({
      status: "error",
      message: err.message
    });
  }

  return res.status(500).json({
    status: "error",
    message: "Something went wrong on the server. Please try again."
  });
});

app.listen(PORT, () => {
  console.log(`DocuSaathi backend running at http://localhost:${PORT}`);
});
