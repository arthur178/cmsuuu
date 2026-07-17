/** Response model — mirrors CMS.API CourseGroup. */
export interface CourseGroup {
  pkid: number;
  description: string;
  /** Courses in this group. Non-zero means the API will refuse to delete it. */
  courseCount: number;
  /** PartnerCourseGroup rows using this group. */
  partnerCourseGroupCount: number;
}

/** Write DTO — mirrors CMS.API CourseGroupRequest. */
export interface CourseGroupRequest {
  pkid: number;
  description: string;
}

/** Search DTO — mirrors CMS.API CourseGroupQuery. */
export interface CourseGroupQuery {
  keyword?: string | null;
}
