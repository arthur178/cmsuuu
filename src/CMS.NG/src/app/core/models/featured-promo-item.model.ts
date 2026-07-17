/** Slim Promotion2 nav object carried on each FeaturedPromoItem. */
export interface PromotionRef {
  pkid: number;
  promoCode: string;
}

/** Slim TrainingCenter nav object carried on each FeaturedPromoItem. */
export interface TrainingCenterRef {
  pkid: number;
  name: string;
}

/** Response model — mirrors CMS.API FeaturedPromoItem. */
export interface FeaturedPromoItem {
  pkid: number;
  /** `yyyy-MM-dd` — a SQL `date`. No timezone, no 'Z'. */
  scheduleOn: string;
  trainingCenterPkid: number;
  /** 1, 2 or 3. */
  slot: number;
  promotionPkid: number;
  topic: string;
  description: string;

  /** FK nav objects. */
  promotion: PromotionRef | null;
  trainingCenter: TrainingCenterRef | null;
}

/** Write DTO — mirrors CMS.API FeaturedPromoItemRequest. */
export interface FeaturedPromoItemRequest {
  pkid: number;
  scheduleOn: string;
  trainingCenterPkid: number;
  slot: number;
  promotionPkid: number;
  topic: string;
  description: string;
}

/** Search DTO — mirrors CMS.API FeaturedPromoItemQuery. */
export interface FeaturedPromoItemQuery {
  trainingCenterPkid?: number | null;
  /** Monday of the selected week (`yyyy-MM-dd`). The API filters Monday..Sunday. */
  weekStart?: string | null;
}

/** Rich PromoCode option — mirrors CMS.API PromotionLookup. */
export interface PromotionLookup {
  pkid: number;
  promoCode: string;
  topic: string;
  description: string;
}
