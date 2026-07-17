/** Slim FK nav object as returned by the Course multi-map. */
export interface CourseNavRef {
  pkid: number;
  name: string;
  /** Customer-facing partner brand for the buyer sheet; may differ from `name`. */
  nameOnCourseDetailPage: string;
}

export interface CourseNavDesc {
  pkid: number;
  description: string;
}

/** Response model — mirrors CMS.API Course. */
export interface Course {
  pkid: number;
  title: string;
  officialTitle: string | null;
  courseId: string;
  prodCourseId: string;
  friendlyUrl: string;
  displayOrder: number;

  partnerPkid: number;
  /** Nullable — Course.CourseGroup_pkid is optional. */
  courseGroupPkid: number | null;
  publishStatusPkid: number;

  /** `yyyy-MM-dd` — a SQL `date`, not a datetime. No UTC suffix, no 'Z' workaround. */
  scheduleOn: string;
  scheduleOff: string;
  hour: number;
  listPrice: number;
  learningCredit: number;

  material: string | null;
  objective: string | null;
  target: string | null;
  prerequisites: string | null;
  outline: string | null;
  towardCertOrExam: string | null;
  note: string | null;
  otherInfo: string | null;
  canRepeat: boolean;

  /** FK nav objects. `courseGroup` is null when the course has no group. */
  partner: CourseNavRef | null;
  courseGroup: CourseNavDesc | null;
  publishStatus: CourseNavDesc | null;

  /** n-n. Populated on single-record reads only. */
  certificationPkids: number[];
  certificationNames: string[];
  jobCategoryPkids: number[];
  jobCategoryNames: string[];

  /** Child-row counts — non-zero means the API refuses to delete this course. */
  faqCount: number;
  relatedLinkCount: number;
  hotCourseCount: number;
  recommCount: number;
  certificationCount: number;
  jobCategoryCount: number;
}

/** Write DTO — mirrors CMS.API CourseRequest. */
export interface CourseRequest {
  pkid: number;
  title: string;
  officialTitle: string | null;
  courseId: string;
  prodCourseId: string;
  friendlyUrl: string;
  displayOrder: number;
  partnerPkid: number;
  courseGroupPkid: number | null;
  publishStatusPkid: number;
  scheduleOn: string | null;
  scheduleOff: string | null;
  hour: number;
  listPrice: number;
  learningCredit: number;
  material: string | null;
  objective: string | null;
  target: string | null;
  prerequisites: string | null;
  outline: string | null;
  towardCertOrExam: string | null;
  note: string | null;
  otherInfo: string | null;
  canRepeat: boolean;
  certificationPkids: number[];
  jobCategoryPkids: number[];
}

/** Search DTO — mirrors CMS.API CourseQuery. */
export interface CourseQuery {
  keyword?: string | null;
  partnerPkid?: number | null;
  courseGroupPkid?: number | null;
  publishStatusPkid?: number | null;
  scheduleOnFrom?: string | null;
  scheduleOnTo?: string | null;
  scheduleOffFrom?: string | null;
  scheduleOffTo?: string | null;
  canRepeat?: boolean | null;
}
