// controllers/verifyController.js
// Handles the POST /api/verify request.
// IMPORTANT: No OCR, AI, or ML model is wired in yet. This only confirms
// that files were received and saved, and returns a static dummy response
// in the exact shape the frontend/result page expects.

function verifyDocuments(req, res) {
  const files = req.files; // populated by multer (array of files)

  if (!files || files.length === 0) {
    return res.status(400).json({
      status: "error",
      message: "No documents were uploaded. Please attach at least one file."
    });
  }

  // Build the "documents" array from whatever was actually uploaded.
  const documents = files.map((file) => ({
    filename: file.originalname,
    status: "Uploaded"
  }));

  return res.status(200).json({
    status: "success",
    message: "Documents uploaded successfully.",
    documents
  });
}

module.exports = { verifyDocuments };
