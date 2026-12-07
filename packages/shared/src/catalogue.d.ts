export type ReevizitDivision = "design" | "technology";
export type CatalogueStatus = "draft" | "published" | "archived" | "disabled";

export type IndicativePriceRange = {
  min: number;
  max: number;
  currency: "NGN" | "USD";
  note?: string;
};

export type PublicServicePackage = {
  id?: string;
  name: string;
  summary: string;
  scope?: string[];
  deliverables?: string[];
  indicativePrice?: IndicativePriceRange;
  displayOrder?: number;
};

export type PublicServiceRecord = {
  id: string;
  division: ReevizitDivision;
  name: string;
  slug: string;
  summary: string;
  description?: string;
  deliverables?: string[];
  process?: string[];
  packages?: PublicServicePackage[];
  indicativePrice?: IndicativePriceRange;
  status?: "published";
  publishedAt: string;
};

export type InquirySubmissionInput = {
  name: string;
  email: string;
  phone?: string | null;
  brief: string;
  serviceIds?: string[];
  packageIds?: string[];
};

export type InquiryValidationResult =
  | {
      valid: true;
      errors: Record<string, never>;
      value: {
        name: string;
        email: string;
        phone: string | null;
        brief: string;
        serviceIds: string[];
        packageIds: string[];
      };
    }
  | { valid: false; errors: Record<string, string> };

export declare const DIVISIONS: readonly ReevizitDivision[];
export declare const CATALOGUE_STATUSES: readonly CatalogueStatus[];
export declare const INQUIRY_INITIAL_STATUS: "pending_review";
export declare function validateInquirySubmission(input: unknown): InquiryValidationResult;
export declare function isPubliclyPublishedService(
  service: unknown
): service is PublicServiceRecord & { status: "published" };
export declare function toPublicServiceRecord(service: unknown): PublicServiceRecord | null;
export declare function listPublicServices(services: unknown): PublicServiceRecord[];
export declare function findPublicServiceBySlug(services: unknown, slug: string): PublicServiceRecord | null;

export declare const CONSULTATION_COMMITMENT_TERMS_VERSION: "consultation-commitment-v1";
export declare function hasAcceptedConsultationCommitmentTerms(
  input: unknown
): input is { commitmentTermsAccepted: true; commitmentTermsVersion: "consultation-commitment-v1" };
