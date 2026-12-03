export type WishlistTier = 'S+' | 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

export type WishlistOccasion = 'birthday' | 'new_year';

export type WishlistFilter = 'all' | WishlistOccasion;

export interface LocalizedText {
  ru: string;
  en: string;
}

export interface WishlistItem {
  id: string;
  tier: WishlistTier;
  occasions: WishlistOccasion[];
  title: LocalizedText;
  subtitle?: LocalizedText;
  note?: LocalizedText;
  price?: string;
  image?: string;
  url?: string;
  gifted?: boolean;
}

export interface TierDefinition {
  tier: WishlistTier;
  backgroundColor: string;
  textColor: string;
}
