export type ArtworkCategory =
  | "Painting"
  | "Sculpture"
  | "Photography"
  | "Craft"
  | "Digital art";

export interface PublicArtwork {
  id: string;
  title: string;
  description: string | null;
  category: string;
  medium: string | null;
  dimensions: string | null;
  year_created: number | null;
  price_kes: number | null;
  currency: "KES" | "USD" | "EUR";
  artist: string;
  artist_bio?: string | null;
  image_urls: string[];
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
}

export interface MemberProfile {
  id: string;
  display_name: string;
  phone: string | null;
  country_code: string;
  created_at: string;
  updated_at: string;
}

export interface ArtistProfile {
  user_id: string;
  artist_name: string;
  biography: string | null;
  disciplines: string[];
  portfolio_url: string | null;
  verification_status: "PENDING" | "VERIFIED" | "REJECTED";
  created_at: string;
}

export interface PaymentReadiness {
  checkout_enabled: boolean;
  providers: Record<string, { label: string; available: boolean; status: string }>;
}

export interface Auction { id: string; artwork_id: string; title: string; category: string; artist: string; starts_at: string; ends_at: string; status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED'; starting_bid_minor: number; highest_bid_minor: number | null; min_increment_minor: number; currency: 'KES' | 'USD' | 'EUR'; }
