// controllers/verifyController.js
// Handles the POST /api/verify request.
// For each uploaded file, spawns the Python inference script (ai_model/predict.py)
// which loads the existing .keras model + classfile5025.txt and runs the
// existing classification + OCR + verification pipeline. This file does NOT
// contain any AI/OCR logic itself — it only shells out to predict.py and
// relays its JSON output.

const path = require("path");
const { spawn } = require("child_process");

const AI_MODEL_DIR = path.join(__dirname, "..", "ai_model");
const PREDICT_SCRIPT = path.join(AI_MODEL_DIR, "predict.py");

// Set PYTHON_BIN in your environment if `python3` isn't on PATH
// (e.g. PYTHON_BIN=venv/bin/python on Windows/venv setups).
const PYTHON_BIN = process.env.PYTHON_BIN || "python3";

/**
 * Runs predict.py on a single image file and resolves with the parsed
 * JSON result it printed to stdout.
 */
function runPredict(imagePath) {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON_BIN, [PREDICT_SCRIPT, imagePath]);

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString(); // model/OCR logs land here, not stdout
    });

    proc.on("error", (err) => {
      // e.g. python3 not found
      reject(new Error(`Failed to start predict.py: ${err.message}`));
    });

    proc.on("close", (code) => {
      if (code !== 0 && !stdout.trim()) {
        reject(new Error(stderr.trim() || `predict.py exited with code ${code}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout.trim().split("\n").pop());
        if (parsed.error) {
          reject(new Error(parsed.error));
        } else {
          resolve(parsed);
        }
      } catch (parseErr) {
        reject(new Error(
          `Could not parse predict.py output as JSON. stdout="${stdout}" stderr="${stderr}"`
        ));
      }
    });
  });
}

async function verifyDocuments(req, res) {
  const files = req.files;

  if (!files || files.length === 0) {
    return res.status(400).json({
      status: "error",
      message: "No documents were uploaded. Please attach at least one file."
    });
  }

  try {
    const documents = await Promise.all(
      files.map(async (file) => {
        try {
          const result = await runPredict(file.path);
          return {
            filename: file.originalname,
            ...result
          };
        } catch (err) {
          // One bad file shouldn't fail the whole batch — report it inline.
          return {
            filename: file.originalname,
            status: "Failed",
            error: err.message
          };
        }
      })
    );

    return res.status(200).json({
      status: "success",
      message: "Documents processed.",
      documents
    });
  } catch (err) {
    console.error("Verification error:", err.message);
    return res.status(500).json({
      status: "error",
      message: "Something went wrong while verifying documents."
    });
  }
}

module.exports = { verifyDocuments };

