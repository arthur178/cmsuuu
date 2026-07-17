/** Response model — mirrors CMS.API Partner. */
export interface Partner {
  pkid: number;
  name: string;
  appKey: string;
  nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string;
  displayOrder: number;
  imageFilename: string | null;
  courseCount: number;
  certificationCount: number;
  courseGroupCount: number;
  promotionCount: number;
  seminarCount: number;
}

/** Write DTO — mirrors CMS.API PartnerRequest. */
export interface PartnerRequest {
  pkid: number;
  name: string;
  appKey: string;
  nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string;
  displayOrder: number;
  imageFilename: string | null;
}

/** Search DTO — mirrors CMS.API PartnerQuery. */
export interface PartnerQuery {
  keyword?: string | null;
}
