import { formatNumber } from '@angular/common';

import { Course } from '@core/models/course.model';

/** One label/value line on the buyer sheet. `multiline` marks long free-text so print CSS lets it flow across pages. */
export interface SheetField {
  label: string;
  value: string;
  multiline?: boolean;
}

/** A titled group of fields, mirroring the admin card sections (minus internal ones). */
export interface SheetSection {
  title: string;
  fields: SheetField[];
}

/** Everything the print view is allowed to render for a course. */
export interface BuyerSheet {
  title: string;
  officialTitle: string | null;
  sections: SheetSection[];
}

/** Number/boolean formatting must match the admin view. */
const PRICE_FORMAT = '1.0-0';
const CREDIT_FORMAT = '1.1-1';

/**
 * The single source of truth for what a buyer sees. Only fields listed here reach the print view —
 * a future internal column added to {@link Course} is excluded by default and cannot silently leak.
 * Optional text fields render only when non-empty (no dangling labels).
 */
export function buildBuyerSheet(course: Course): BuyerSheet {
  const basic: SheetField[] = [
    { label: '時數', value: `${course.hour}` },
    { label: '定價', value: formatNumber(course.listPrice, 'en-US', PRICE_FORMAT) },
    { label: '點數', value: formatNumber(course.learningCredit, 'en-US', CREDIT_FORMAT) },
    { label: '上架日期', value: course.scheduleOn },
    { label: '下架日期', value: course.scheduleOff },
    { label: '允許重聽', value: course.canRepeat ? '是' : '否' },
  ];

  // Customer-facing partner brand; fall back to the plain name if the public one is blank.
  const partnerName = course.partner
    ? course.partner.nameOnCourseDetailPage?.trim() || course.partner.name
    : '';
  const classification: SheetField[] = [];
  pushIf(classification, '原廠', partnerName);
  pushIf(classification, '課程群組', course.courseGroup?.description);

  const tags: SheetField[] = [];
  pushIf(tags, '認證', course.certificationNames.join('、'));
  pushIf(tags, '職務類別', course.jobCategoryNames.join('、'));

  const content: SheetField[] = [];
  pushIf(content, '課程目標', course.objective, true);
  pushIf(content, '適合對象', course.target, true);
  pushIf(content, '先備知識', course.prerequisites, true);
  pushIf(content, '課程大綱', course.outline, true);
  pushIf(content, '考試／認證說明', course.towardCertOrExam, true);
  pushIf(content, '教材', course.material, true);
  pushIf(content, '備註', course.note, true);
  pushIf(content, '其他資訊', course.otherInfo, true);

  const sections: SheetSection[] = [
    { title: '基本資料', fields: basic },
    { title: '分類', fields: classification },
    { title: '認證／職務類別', fields: tags },
    { title: '課程內容', fields: content },
  ].filter((s) => s.fields.length > 0);

  return {
    title: course.title,
    officialTitle: course.officialTitle,
    sections,
  };
}

/** Strip characters illegal in filenames so the browser's Save-as-PDF dialog pre-fills a clean name. */
export function sanitizeTitle(title: string): string {
  // eslint-disable-next-line no-control-regex
  return title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim();
}

function pushIf(fields: SheetField[], label: string, value: string | null | undefined, multiline = false): void {
  const trimmed = value?.trim();
  if (trimmed) fields.push({ label, value: trimmed, multiline });
}
