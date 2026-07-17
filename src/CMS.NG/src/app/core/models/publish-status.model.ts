/** Response model — mirrors CMS.API PublishStatus. */
export interface PublishStatus {
  /** tinyint — caller-supplied on create, immutable afterwards. */
  pkid: number;
  description: string;
  isDraft: boolean;
  isPublished: boolean;
  isDiscontinued: boolean;
  /** Course rows referencing this status. */
  courseCount: number;
  /** Promotion2 rows referencing this status. */
  promotionCount: number;
}

/** Write DTO — mirrors CMS.API PublishStatusRequest. */
export interface PublishStatusRequest {
  pkid: number;
  description: string;
  isDraft: boolean;
  isPublished: boolean;
  isDiscontinued: boolean;
}

/** Search DTO — mirrors CMS.API PublishStatusQuery. Flags are tri-state (null = no filter). */
export interface PublishStatusQuery {
  keyword?: string | null;
  isDraft?: boolean | null;
  isPublished?: boolean | null;
  isDiscontinued?: boolean | null;
}
