export declare const APP_NAME: string;
export declare const APP_DESCRIPTION: string;
export declare const API_PREFIX: string;
export declare const BRAND_CONFIG: Readonly<{
  name: string;
  legalName: string;
  tagline: string;
  logo: { mode: string; assetPath: string | null; replacementNote: string };
  faviconPath: string | null;
  colors: { primary: string; secondary: string; accent: string };
  typography: { display: string; body: string };
  contact: { email: string; phone: string; whatsapp: string; address: string };
}>;

export type { ReevizitDivision, CatalogueStatus, PublicServiceRecord, PublicServicePackage, IndicativePriceRange, InquirySubmissionInput, InquiryValidationResult } from "./catalogue.js";
export { DIVISIONS, CATALOGUE_STATUSES, INQUIRY_INITIAL_STATUS, CONSULTATION_COMMITMENT_TERMS_VERSION, hasAcceptedConsultationCommitmentTerms, validateInquirySubmission, isPubliclyPublishedService, toPublicServiceRecord, listPublicServices, findPublicServiceBySlug } from "./catalogue.js";
export type { DisplayMoneyCurrency } from "./money.js";
export { roundDisplayPrice, roundDisplayAmount, formatDisplayMoney, consultationCommitmentFromDisplayPrice } from "./money.js";
