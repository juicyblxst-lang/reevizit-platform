export type ReevizitDivision = "design" | "technology";
export type CatalogueStatus = "draft" | "published" | "archived";

export type IndicativePriceRange = { min: number; max: number; currency: "NGN" | "USD"; note?: string };\nexport type PublicServicePackage = { id?: string; name: string; summary: string; scope?: string[]; deliverables?: string[]; indicativePrice?: IndicativePriceRange; displayOrder?: number };\n\nexport type PublicServiceRecord = {
  id: string;
  division: ReevizitDivision;
  name: string;
  slug: string;
  summary: string;
  description?: string | null;
  deliverables?: string[];
  process?: string[];\n  packages?: PublicServicePackage[];\n  indicativePrice?: IndicativePriceRange;
  status: CatalogueStatus;
  publishedAt?: string | null;
  updatedAt?: string;
};

export type InquirySubmissionInput = {
  name: string;
  email: string;
  phone?: string | null;
  brief: string;
  serviceIds?: string[];
};

export type InquiryValidationResult =
  | { valid: true; errors: Record<string, never>; value: Required<Pick<InquirySubmissionInput, "name" | "email" | "brief">> & { phone: string | null; serviceIds: string[] } }
  | { valid: false; errors: Record<string, string> };

export declare const DIVISIONS: readonly ReevizitDivision[];
export declare const CATALOGUE_STATUSES: readonly CatalogueStatus[];
export declare const INQUIRY_INITIAL_STATUS: "pending_review";
export declare function validateInquirySubmission(input: unknown): InquiryValidationResult;
export declare function isPubliclyPublishedService(service: unknown): service is PublicServiceRecord & { status: "published"; publishedAt: string };
export declare function toPublicServiceRecord(service: unknown): PublicServiceRecord | null;\nexport declare function listPublicServices(services: unknown): PublicServiceRecord[];
export declare function findPublicServiceBySlug(services: unknown, slug: string): PublicServiceRecord | null;
