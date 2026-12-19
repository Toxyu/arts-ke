/** Shared, client-safe ARTS KE domain contracts.
 * Never place credentials, provider tokens, or privileged database fields here.
 */
export type UUID = string;
export type ISODateTime = string;
export type AccountRole = "BUYER" | "ARTIST" | "GALLERY" | "ADMIN" | "SUPER_ADMIN";
export type InterestCategory = "Artist / creator" | "Collector / buyer" | "Gallery / institution" | "Interested in auctions";

export interface MemberProfile {
  id: UUID;
  display_name: string;
  phone: string | null;
  country_code: string;
  role: AccountRole;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface ArtworkSummary {
  id: UUID;
  title: string;
  artist_name: string;
  medium: string | null;
  description: string | null;
  currency: "KES" | "USD";
  asking_price_minor: number | null;
  image_url: string | null;
  created_at: ISODateTime;
}

export interface InterestSubmission {
  name: string;
  email: string;
  role: InterestCategory;
  portfolio_url?: string | null;
  website?: string | null;
}

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE";

export interface ApiError {
  success: false;
  code: ApiErrorCode;
  error: string;
  request_id?: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}
