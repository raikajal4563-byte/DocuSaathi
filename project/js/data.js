/* ==========================================================================
   DocuSaathi — data.js
   Static service + document definitions. No backend, no network calls.
   ========================================================================== */

const SERVICES = [
  {
    id: "loan",
    title: "Loan",
    tagline: "Home, personal & vehicle loans",
    icon: "loan",
    docs: [
      { code: "AADHAAR_CARD", label: "Aadhaar Card" },
      { code: "PAN_CARD", label: "PAN Card" },
      { code: "SALARY_SLIP", label: "Salary Slip" },
      { code: "BANK_STATEMENT", label: "Bank Statement" },
      { code: "FORM_16", label: "Form 16" }
    ]
  },
  {
    id: "scholarship",
    title: "Scholarship",
    tagline: "Merit & need-based applications",
    icon: "scholarship",
    docs: [
      { code: "AADHAAR_CARD", label: "Aadhaar Card" },
      { code: "MARKSHEET", label: "Latest Marksheet" },
      { code: "INCOME_CERTIFICATE", label: "Income Certificate" },
      { code: "BONAFIDE_CERTIFICATE", label: "Bonafide Certificate" },
      { code: "BANK_PASSBOOK", label: "Bank Passbook" }
    ]
  },
  {
    id: "passport",
    title: "Passport",
    tagline: "Fresh issue & renewal",
    icon: "passport",
    docs: [
      { code: "AADHAAR_CARD", label: "Aadhaar Card" },
      { code: "BIRTH_CERTIFICATE", label: "Birth Certificate" },
      { code: "ADDRESS_PROOF", label: "Address Proof" },
      { code: "PASSPORT_PHOTO", label: "Passport-size Photo" }
    ]
  },
  {
    id: "kyc",
    title: "KYC Verification",
    tagline: "Bank & fintech onboarding",
    icon: "kyc",
    docs: [
      { code: "AADHAAR_CARD", label: "Aadhaar Card" },
      { code: "PAN_CARD", label: "PAN Card" },
      { code: "ADDRESS_PROOF", label: "Address Proof" },
      { code: "SELFIE_PHOTO", label: "Live Selfie Photo" }
    ]
  }
];

// Placeholder result payload — static, no AI / backend involved.
const SAMPLE_RESULT = {
  documentType: "AADHAAR_CARD",
  confidence: 98,
  ocrText: "Government of India — Unique Identification Authority of India. Sample extracted text for preview purposes only.",
  status: "Verified",
  suggestions: "No issues found."
};

function getServiceById(id) {
  return SERVICES.find((s) => s.id === id) || null;
}
