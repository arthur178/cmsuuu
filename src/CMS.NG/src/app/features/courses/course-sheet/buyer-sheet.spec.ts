import { Course } from '@core/models/course.model';
import { buildBuyerSheet, sanitizeTitle } from './buyer-sheet';

function course(overrides: Partial<Course> = {}): Course {
  return {
    pkid: 7,
    title: 'Azure 系統管理',
    officialTitle: 'AZ-104 Azure Administrator',
    courseId: 'AZ-104',
    prodCourseId: 'P-AZ-104',
    friendlyUrl: 'az-104',
    displayOrder: 9,
    partnerPkid: 1,
    courseGroupPkid: 3,
    publishStatusPkid: 2,
    scheduleOn: '2026-07-14',
    scheduleOff: '2036-07-14',
    hour: 21,
    listPrice: 18000,
    learningCredit: 3.5,
    material: '官方教材',
    objective: '學會管理 Azure',
    target: 'IT 人員',
    prerequisites: null,
    outline: '第一章 ...',
    towardCertOrExam: null,
    note: null,
    otherInfo: null,
    canRepeat: true,
    partner: { pkid: 1, name: 'Microsoft微軟', nameOnCourseDetailPage: 'Microsoft' },
    courseGroup: { pkid: 3, description: '雲端運算' },
    publishStatus: { pkid: 2, description: '上架中' },
    certificationPkids: [11],
    certificationNames: ['Azure Administrator'],
    jobCategoryPkids: [3],
    jobCategoryNames: ['系統管理', '雲端維運'],
    faqCount: 0,
    relatedLinkCount: 0,
    hotCourseCount: 0,
    recommCount: 0,
    certificationCount: 1,
    jobCategoryCount: 2,
    ...overrides,
  };
}

/** Every value that must NEVER reach a buyer, for the leak assertion below. */
function internalValues(c: Course): string[] {
  return [
    String(c.pkid),
    c.courseId,
    c.prodCourseId,
    c.friendlyUrl,
    String(c.displayOrder),
    c.publishStatus!.description,
  ];
}

describe('buildBuyerSheet', () => {
  it('renders the customer-facing partner name, not the internal one', () => {
    const sheet = buildBuyerSheet(course());
    const values = allValues(sheet);
    expect(values).toContain('Microsoft');
    expect(values).not.toContain('Microsoft微軟');
  });

  it('falls back to the plain partner name when the public one is blank', () => {
    const sheet = buildBuyerSheet(
      course({ partner: { pkid: 1, name: '內部名稱', nameOnCourseDetailPage: '   ' } }),
    );
    expect(allValues(sheet)).toContain('內部名稱');
  });

  it('formats 定價 as an integer and 點數 to one decimal, 允許重聽 as 是/否', () => {
    const sheet = buildBuyerSheet(course({ listPrice: 18000, learningCredit: 3.5, canRepeat: false }));
    const byLabel = fieldMap(sheet);
    expect(byLabel.get('定價')).toBe('18,000');
    expect(byLabel.get('點數')).toBe('3.5');
    expect(byLabel.get('允許重聽')).toBe('否');
  });

  it('omits empty optional fields (no dangling labels)', () => {
    const sheet = buildBuyerSheet(
      course({ prerequisites: null, note: '', otherInfo: '   ', towardCertOrExam: null }),
    );
    const labels = allLabels(sheet);
    expect(labels).not.toContain('先備知識');
    expect(labels).not.toContain('備註');
    expect(labels).not.toContain('其他資訊');
    expect(labels).not.toContain('考試／認證說明');
    // A present optional field still shows.
    expect(labels).toContain('課程大綱');
  });

  it('drops a whole section when it has no fields', () => {
    const sheet = buildBuyerSheet(
      course({ certificationNames: [], jobCategoryNames: [] }),
    );
    expect(sheet.sections.map((s) => s.title)).not.toContain('認證／職務類別');
  });

  it('joins certification and job-category lists into text', () => {
    const byLabel = fieldMap(buildBuyerSheet(course()));
    expect(byLabel.get('認證')).toBe('Azure Administrator');
    expect(byLabel.get('職務類別')).toBe('系統管理、雲端維運');
  });

  it('leaks zero internal fields', () => {
    const c = course();
    const values = allValues(buildBuyerSheet(c));
    for (const internal of internalValues(c)) {
      expect(values).not.toContain(internal);
    }
    // And no label carries an internal name.
    const labels = allLabels(buildBuyerSheet(c));
    for (const banned of ['主代碼', '簡介代碼', '科目代碼', '友善網址', '顯示順序', '上架狀態']) {
      expect(labels).not.toContain(banned);
    }
  });
});

describe('sanitizeTitle', () => {
  it('strips filename-illegal characters and collapses whitespace', () => {
    expect(sanitizeTitle('AZ-104: Azure / Admin?')).toBe('AZ-104 Azure Admin');
    expect(sanitizeTitle('  多   空白  ')).toBe('多 空白');
  });

  it('returns empty string for a title made only of illegal characters', () => {
    expect(sanitizeTitle('///')).toBe('');
  });
});

function allValues(sheet: ReturnType<typeof buildBuyerSheet>): string[] {
  return sheet.sections.flatMap((s) => s.fields.map((f) => f.value));
}

function allLabels(sheet: ReturnType<typeof buildBuyerSheet>): string[] {
  return sheet.sections.flatMap((s) => s.fields.map((f) => f.label));
}

function fieldMap(sheet: ReturnType<typeof buildBuyerSheet>): Map<string, string> {
  return new Map(sheet.sections.flatMap((s) => s.fields.map((f) => [f.label, f.value] as const)));
}
