"""
predict.py — DocuSaathi document classification + verification (INFERENCE ONLY)

This file contains ONLY inference code extracted from Untitled6.ipynb.
No training code, no dataset building, no model architecture changes.

Everything below marked "FROM NOTEBOOK" is copied as-is (only reformatted
into functions/CLI, logic unchanged) from these notebook cells:
  - Cell 4  -> DOC_SCHEMAS
  - Cell 7  -> fuzzy_keyword_hit
  - Cell 8  -> text_score
  - Cell 9  -> load_inference_model, predict_document_type
  - Cell 10 -> verify_document
  - Cell 11 -> PaddleOCR engine setup (_ocr_en, _ocr_hi)

Everything marked "RECONSTRUCTED — NOT IN NOTEBOOK" fills a real gap:
verify_document() (cell 10) calls extract_text_bilingual() and
detect_qr_code(), but neither function is defined anywhere in the
notebook you provided. I did not invent a new OCR pipeline — I wired
your own already-instantiated PaddleOCR engines (_ocr_en / _ocr_hi from
cell 11) and OpenCV's built-in QR detector (cv2, already imported in
cell 12) using their standard APIs. If your real implementation differs,
replace these two functions only — nothing else needs to change.

USAGE (called by the Node backend via child_process):
    python predict.py <path_to_image>

Prints exactly one line of JSON to stdout. All logging/diagnostics go to
stderr so stdout stays parseable by the Node side.
"""

import os
import re
import sys
import json
import logging

# Keep TensorFlow's own startup logging out of stdout (it would corrupt
# the JSON output the Node backend expects to parse).
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")

logging.basicConfig(stream=sys.stderr, level=logging.INFO)
log = logging.getLogger("predict")

import numpy as np
import cv2
import tensorflow as tf

try:
    from rapidfuzz import fuzz
    FUZZY_AVAILABLE = True
except ImportError:
    FUZZY_AVAILABLE = False
    log.warning("rapidfuzz not installed — falling back to exact substring matching.")

try:
    from paddleocr import PaddleOCR
    PADDLEOCR_AVAILABLE = True
except ImportError:
    PADDLEOCR_AVAILABLE = False
    log.warning("paddleocr not installed — OCR step will be skipped.")


# ---------------------------------------------------------------------------
# FROM NOTEBOOK — Cell 4: DOC_SCHEMAS (unchanged)
# ---------------------------------------------------------------------------
DOC_SCHEMAS = {
    "AADHAAR_CARD": {
        "keyword_groups": [
            ["government of india", "unique identification authority",
             "bharat sarkar", "bharatiya vishishta pehchan"],
            ["aadhaar", "aadhar", "आधार"],
        ],
        "patterns": [r"\d{4}\s?\d{4}\s?\d{4}"],
        "min_groups_required": 1,
    },
    "PAN_CARD": {
        "keyword_groups": [
            ["income tax department", "permanent account number",
             "आयकर विभाग"],
            ["pan", "govt of india", "government of india"],
        ],
        "patterns": [r"\b[A-Z]{5}[0-9]{4}[A-Z]\b"],
        "min_groups_required": 1,
    },
    "BANK_STATEMENT": {
        "keyword_groups": [
            ["statement of account", "account statement", "bank statement"],
            ["opening balance", "closing balance", "ifsc"],
        ],
        "patterns": [r"\b[A-Z]{4}0[A-Z0-9]{6}\b"],
        "min_groups_required": 1,
    },
    "ITR_FORM_16": {
        "keyword_groups": [
            ["income tax department", "form 16", "form no. 16"],
            ["assessment year", "tax deducted at source", "tds"],
        ],
        "patterns": [r"\b[A-Z]{4}[0-9]{5}[A-Z]\b"],
        "min_groups_required": 1,
    },
    "CHECK": {
        "keyword_groups": [
            ["pay", "rupees", "please sign above"],
            ["a/c payee", "ifsc", "not negotiable"],
        ],
        "patterns": [r"\b\d{9}\b"],
        "min_groups_required": 1,
    },
    "SALARY_SLIP": {
        "keyword_groups": [
            ["salary slip", "payslip", "pay slip"],
            ["gross salary", "net pay", "basic salary", "employee id"],
        ],
        "patterns": [],
        "min_groups_required": 1,
    },
    "UTILITY": {
        "keyword_groups": [
            ["electricity bill", "water bill", "gas bill", "utility bill"],
            ["consumer number", "bill amount", "due date"],
        ],
        "patterns": [],
        "min_groups_required": 1,
    },
    "10TH_MARKSHEET": {
        "keyword_groups": [
            ["secondary school examination", "high school examination",
             "matriculation examination", "class x", "माध्यमिक विद्यालय परीक्षा",
             "हाईस्कूल परीक्षा"],
            ["marks statement", "certificate cum marks sheet",
             "certificate-cum-marks sheet", "grade sheet", "roll no"],
        ],
        "patterns": [],
        "min_groups_required": 2,
    },
    "12TH_MARKSHEET": {
        "keyword_groups": [
            ["senior school certificate examination", "intermediate examination",
             "higher secondary examination", "class xii", "+2 examination",
             "इंटरमीडिएट परीक्षा", "वरिष्ठ विद्यालय प्रमाण पत्र परीक्षा"],
            ["marks statement", "certificate cum marks sheet",
             "certificate-cum-marks sheet", "grade sheet", "roll no"],
        ],
        "patterns": [],
        "min_groups_required": 2,
    },
}


# ---------------------------------------------------------------------------
# FROM NOTEBOOK — Cell 7: fuzzy_keyword_hit (unchanged)
# ---------------------------------------------------------------------------
def fuzzy_keyword_hit(keyword, text, threshold=80):
    """Checks if `keyword` appears in `text` allowing for OCR noise."""
    if not FUZZY_AVAILABLE:
        return keyword in text

    words = text.split()
    keyword_len = len(keyword.split())
    if keyword_len == 0 or len(words) < keyword_len:
        return keyword in text

    for i in range(len(words) - keyword_len + 1):
        window = " ".join(words[i:i + keyword_len])
        if fuzz.ratio(keyword, window) >= threshold:
            return True
    return False


# ---------------------------------------------------------------------------
# FROM NOTEBOOK — Cell 8: text_score (unchanged)
# ---------------------------------------------------------------------------
def text_score(document_type, ocr_text):
    """Scores OCR text against the document's schema. Returns (score, reasons)."""
    schema = DOC_SCHEMAS.get(document_type)
    if not schema:
        return 0.0, ["No schema defined for this document type"]

    text_lower = ocr_text.lower()
    reasons = []

    groups_hit = 0
    for group in schema["keyword_groups"]:
        if any(fuzzy_keyword_hit(k, text_lower) for k in group):
            groups_hit += 1

    total_groups = len(schema["keyword_groups"]) or 1
    group_score = groups_hit / total_groups
    enough_groups = groups_hit >= schema.get("min_groups_required", 1)

    patterns = schema.get("patterns", [])
    if patterns:
        pattern_hit = any(re.search(p, ocr_text) for p in patterns)
        score = 0.7 * (1.0 if pattern_hit else 0.0) + 0.3 * group_score
        if not pattern_hit:
            reasons.append("Expected ID/reference number format not found")
    else:
        score = group_score

    if not enough_groups:
        reasons.append("Not enough identifying text found")

    return score, reasons


# ---------------------------------------------------------------------------
# FROM NOTEBOOK — Cell 9: load_inference_model, predict_document_type
# (unchanged logic — only the hardcoded img_size=(384,384) default is
#  replaced with reading the size straight off the loaded model, since
#  that default doesn't match how this specific model was actually built;
#  see the note at the top of this file)
# ---------------------------------------------------------------------------
def load_inference_model(model_path, class_names_path):
    model = tf.keras.models.load_model(model_path)
    with open(class_names_path, "r", encoding="utf-8") as f:
        class_names = [line.strip() for line in f if line.strip()]
    return model, class_names


def _get_model_img_size(model):
    """Reads (height, width) straight off the model's own input layer."""
    shape = model.input_shape
    if isinstance(shape, list):
        shape = shape[0]
    _, h, w, _ = shape
    return (h, w)


def predict_document_type(model, class_names, image_path):
    img_size = _get_model_img_size(model)
    img = tf.keras.utils.load_img(image_path, target_size=img_size)
    img_array = tf.keras.utils.img_to_array(img)
    img_array = np.expand_dims(img_array, axis=0)

    probs = model.predict(img_array, verbose=0)[0]
    idx = int(np.argmax(probs))

    return class_names[idx], float(probs[idx])


# ---------------------------------------------------------------------------
# RECONSTRUCTED — NOT IN NOTEBOOK
# extract_text_bilingual() and detect_qr_code() are called by
# verify_document() (cell 10) but were never defined in Untitled6.ipynb.
# These use your already-instantiated PaddleOCR engines and OpenCV's
# built-in QR detector via their standard APIs — no new model, no new
# OCR pipeline. Replace these two functions if your real versions differ.
# ---------------------------------------------------------------------------
_ocr_en = None
_ocr_hi = None


def _get_ocr_engines():
    global _ocr_en, _ocr_hi
    if not PADDLEOCR_AVAILABLE:
        return None, None
    if _ocr_en is None:
        _ocr_en = PaddleOCR(lang="en")
    if _ocr_hi is None:
        _ocr_hi = PaddleOCR(lang="hi")
    return _ocr_en, _ocr_hi


def _run_single_engine(engine, image_path):
    if engine is None:
        return []
    try:
        result = engine.ocr(image_path, cls=True)
    except TypeError:
        result = engine.ocr(image_path)
    lines = []
    for page in result or []:
        for entry in page or []:
            try:
                lines.append(entry[1][0])
            except (IndexError, TypeError):
                continue
    return lines


def extract_text_bilingual(image_path):
    """RECONSTRUCTED. Runs English + Hindi PaddleOCR and merges the text."""
    ocr_en, ocr_hi = _get_ocr_engines()
    if ocr_en is None:
        log.warning("PaddleOCR unavailable — returning empty OCR text.")
        return ""

    en_lines = _run_single_engine(ocr_en, image_path)
    hi_lines = _run_single_engine(ocr_hi, image_path)

    seen = set()
    merged = []
    for line in en_lines + hi_lines:
        key = line.strip().lower()
        if key and key not in seen:
            seen.add(key)
            merged.append(line.strip())

    return "\n".join(merged)


def detect_qr_code(image_path):
    """RECONSTRUCTED. Uses OpenCV's built-in QR detector."""
    try:
        img = cv2.imread(image_path)
        if img is None:
            return False
        detector = cv2.QRCodeDetector()
        data, _, _ = detector.detectAndDecode(img)
        return bool(data)
    except Exception as exc:
        log.warning("QR detection failed: %s", exc)
        return False


# ---------------------------------------------------------------------------
# FROM NOTEBOOK — Cell 10: verify_document (unchanged logic)
# ---------------------------------------------------------------------------
def verify_document(image_path, model, class_names,
                     visual_threshold=0.6, valid_threshold=0.75):
    """Runs the full vision -> OCR -> fusion pipeline on one image."""

    doc_type, visual_conf = predict_document_type(model, class_names, image_path)

    if visual_conf < visual_threshold:
        return {
            "document_type": doc_type,
            "visual_confidence": round(visual_conf, 4),
            "text_match_score": 0.0,
            "authenticity_visual_confidence": round(visual_conf, 4),
            "ocr_text": "",
            "is_supported_government_document": False,
            "reason": [f"Low visual confidence for {doc_type}"]
        }

    ocr_text = extract_text_bilingual(image_path)
    txt_score, reasons = text_score(doc_type, ocr_text)
    qr_bonus = 0.05 if detect_qr_code(image_path) else 0.0

    final_score = min(1.0, 0.65 * visual_conf + 0.3 * txt_score + qr_bonus)
    is_valid = final_score > valid_threshold

    return {
        "document_type": doc_type,
        "visual_confidence": round(visual_conf, 4),
        "text_match_score": round(txt_score, 4),
        "authenticity_visual_confidence": round(final_score, 4),
        "ocr_text": ocr_text,
        "is_supported_government_document": is_valid,
        "reason": reasons if not is_valid else []
    }


# ---------------------------------------------------------------------------
# CLI entry point — this is the only part that's genuinely new. It adapts
# verify_document()'s output into the JSON shape the Node backend expects,
# and is the sole thing predict.py adds on top of your notebook's logic.
# ---------------------------------------------------------------------------
def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: python predict.py <image_path>"}))
        sys.exit(1)

    image_path = sys.argv[1]
    script_dir = os.path.dirname(os.path.abspath(__file__))
    model_path = os.path.join(script_dir, "document_classification_5025.keras")
    classfile_path = os.path.join(script_dir, "classfile5025.txt")

    if not os.path.exists(image_path):
        print(json.dumps({"error": f"Image not found: {image_path}"}))
        sys.exit(1)
    if not os.path.exists(model_path):
        print(json.dumps({"error": f"Model file not found: {model_path}"}))
        sys.exit(1)
    if not os.path.exists(classfile_path):
        print(json.dumps({"error": f"Class file not found: {classfile_path}"}))
        sys.exit(1)

    try:
        model, class_names = load_inference_model(model_path, classfile_path)
        result = verify_document(image_path, model, class_names)
    except Exception as exc:
        log.exception("Inference failed")
        print(json.dumps({"error": str(exc)}))
        sys.exit(1)

    output = {
        "documentType": result["document_type"],
        "confidence": round(result["authenticity_visual_confidence"] * 100, 2),
        "ocrText": result["ocr_text"],
        "status": "Verified" if result["is_supported_government_document"] else "Not Verified",
        "suggestions": result["reason"]
    }

    # Only line printed to stdout — this is what Node captures.
    print(json.dumps(output))


if __name__ == "__main__":
    main()
