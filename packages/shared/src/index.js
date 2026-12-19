/** Shared, non-secret application identity and defaults. */
export const APP_NAME = "Reevizit";
export const APP_DESCRIPTION = "Creative and technology services.";

/**
 * Replace these values when the real brand assets and company details are ready.
 * This configuration is deliberately separate from business logic.
 */
export const BRAND_CONFIG = Object.freeze({
  name: "Reevizit",
  legalName: "[COMPANY_LEGAL_NAME_PENDING]",
  tagline: "[APPROVED_COMPANY_TAGLINE_PENDING]",
  logo: {
    mode: "wordmark-placeholder",
    assetPath: null,
    replacementNote: "Replace with the approved Reevizit logo asset.",
  },
  faviconPath: null,
  // Temporary implementation tokens; replace after the visual identity is approved.
  colors: {
    primary: "#202020",
    secondary: "#F3F3F0",
    accent: "#B9F36A",
  },
  typography: {
    display: "[APPROVED_DISPLAY_FONT_PENDING]",
    body: "[APPROVED_BODY_FONT_PENDING]",
  },
  contact: {
    email: "[PUBLIC_COMPANY_EMAIL_PENDING]",
    phone: "[PUBLIC_COMPANY_PHONE_PENDING]",
    whatsapp: "[COMPANY_WHATSAPP_NUMBER_PENDING]",
    address: "[REGISTERED_OR_PUBLIC_ADDRESS_PENDING]",
  },
});

export const API_PREFIX = "/api/v1";

export { DIVISIONS, CATALOGUE_STATUSES, INQUIRY_INITIAL_STATUS, CONSULTATION_COMMITMENT_TERMS_VERSION, hasAcceptedConsultationCommitmentTerms, validateInquirySubmission, isPubliclyPublishedService, toPublicServiceRecord, listPublicServices, findPublicServiceBySlug } from "./catalogue.js";
export { roundDisplayPrice, roundDisplayAmount, formatDisplayMoney, consultationCommitmentFromDisplayPrice } from "./money.js";
