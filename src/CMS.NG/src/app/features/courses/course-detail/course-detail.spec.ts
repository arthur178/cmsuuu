import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NEVER, of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { Course } from '@core/models/course.model';
import { CourseService } from '@core/services/course.service';
import { QrCodeService } from '@core/services/qr-code.service';
import { CourseDetail } from './course-detail';

function course(overrides: Partial<Course> = {}): Course {
  return {
    pkid: 1,
    title: 'Azure 系統管理',
    officialTitle: null,
    courseId: 'AZ-104',
    prodCourseId: 'P-AZ-104',
    friendlyUrl: 'az-104',
    displayOrder: 1,
    partnerPkid: 1,
    courseGroupPkid: 3,
    publishStatusPkid: 2,
    scheduleOn: '2026-07-14',
    scheduleOff: '2036-07-14',
    hour: 21,
    listPrice: 18000,
    learningCredit: 3.5,
    material: null,
    objective: null,
    target: null,
    prerequisites: null,
    outline: null,
    towardCertOrExam: null,
    note: null,
    otherInfo: null,
    canRepeat: true,
    partner: { pkid: 1, name: 'Microsoft微軟', nameOnCourseDetailPage: 'Microsoft' },
    courseGroup: { pkid: 3, description: '雲端運算' },
    publishStatus: { pkid: 2, description: '上架中' },
    certificationPkids: [11],
    certificationNames: ['Microsoft微軟 — Azure Administrator'],
    jobCategoryPkids: [3],
    jobCategoryNames: ['系統管理'],
    faqCount: 0,
    relatedLinkCount: 0,
    hotCourseCount: 0,
    recommCount: 0,
    certificationCount: 1,
    jobCategoryCount: 1,
    ...overrides,
  };
}

describe('CourseDetail', () => {
  let fixture: ComponentFixture<CourseDetail>;
  let service: jasmine.SpyObj<CourseService>;
  let qrService: jasmine.SpyObj<QrCodeService>;
  let router: Router;

  async function setup(pkid: string, data: Course = course()): Promise<void> {
    service = jasmine.createSpyObj<CourseService>('CourseService', ['getByPkid']);
    service.getByPkid.and.returnValue(of(data));

    // Stub the QR encoder so the embedded <app-qr-code> stays deterministic and we can assert the URL.
    qrService = jasmine.createSpyObj<QrCodeService>('QrCodeService', ['toDataUrl']);
    qrService.toDataUrl.and.resolveTo('data:image/png;base64,QQ==');

    await TestBed.configureTestingModule({
      imports: [CourseDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: CourseService, useValue: service },
        { provide: QrCodeService, useValue: qrService },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['pkid', pkid]]) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseDetail);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  it('loads the course by pkid and renders its fields', async () => {
    await setup('1');
    fixture.detectChanges();

    expect(service.getByPkid).toHaveBeenCalledWith(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-title"]')?.textContent).toContain('Azure 系統管理');
    expect(el.querySelector('[data-testid="view-courseId"]')?.textContent).toContain('AZ-104');
    expect(el.querySelector('[data-testid="view-scheduleOn"]')?.textContent).toContain('2026-07-14');
  });

  it('links the three FK values to their (built) parent detail pages', async () => {
    await setup('1');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="view-partner"] a')?.getAttribute('href')).toBe(
      '/partners/1',
    );
    expect(el.querySelector('[data-testid="view-course-group"] a')?.getAttribute('href')).toBe(
      '/course-groups/3',
    );
    expect(el.querySelector('[data-testid="view-publish-status"] a')?.getAttribute('href')).toBe(
      '/publish-statuses/2',
    );
  });

  it('renders a dash and no link when the course has no group', async () => {
    await setup('1', course({ courseGroup: null, courseGroupPkid: null }));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const cell = el.querySelector('[data-testid="view-course-group"]')!;
    expect(cell.querySelector('a')).toBeNull();
    expect(cell.textContent).toContain('—');
  });

  it('lists the n-n certification and job-category names', async () => {
    await setup('1');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="view-certifications"]')?.textContent).toContain(
      'Azure Administrator',
    );
    expect(el.querySelector('[data-testid="view-job-categories"]')?.textContent).toContain(
      '系統管理',
    );
  });

  it('warns that a referenced course cannot be deleted', async () => {
    await setup('1', course({ recommCount: 3 }));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-recommCount"]')?.textContent).toContain('3');
    expect(el.querySelector('.hint-message')?.textContent).toContain('無法刪除');
  });

  it('omits the warning when only n-n assignments exist (those cascade)', async () => {
    // certificationCount / jobCategoryCount are non-zero but do NOT block the delete.
    await setup('1');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.hint-message')).toBeNull();
  });

  it('renders a QR code encoding the public course URL, titled by CourseId', async () => {
    await setup('1');
    fixture.detectChanges();

    // URL = https://www.uuu.com.tw/Course/Show/{pkid}/{CourseId}
    expect(qrService.toDataUrl).toHaveBeenCalledWith('https://www.uuu.com.tw/Course/Show/1/AZ-104');

    const qr = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="course-qr"]')!;
    expect(qr).not.toBeNull();
    expect(qr.querySelector('[data-testid="qr-title"]')?.textContent).toContain('AZ-104');
  });

  it('rebuilds the QR URL from a different record', async () => {
    await setup('42', course({ pkid: 42, courseId: 'AZ-305' }));
    fixture.detectChanges();

    expect(qrService.toDataUrl).toHaveBeenCalledWith('https://www.uuu.com.tw/Course/Show/42/AZ-305');
  });

  it('navigates to the edit page', async () => {
    await setup('1');
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { edit: () => void }).edit();

    expect(router.navigate).toHaveBeenCalledWith(['/courses', 1, 'edit']);
  });

  it('navigates to the print sheet from the export button', async () => {
    await setup('1');
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { exportPdf: () => void }).exportPdf();

    expect(router.navigate).toHaveBeenCalledWith(['/courses', 1, 'sheet']);
  });

  it('disables the export button while the course has not loaded', async () => {
    await setup('1');
    // A never-emitting load leaves course() null, so the button stays disabled.
    service.getByPkid.and.returnValue(NEVER);
    fixture.detectChanges();

    const btn = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="export-pdf-button"] button',
    );
    expect(btn?.hasAttribute('disabled')).toBeTrue();
  });

  it('enables the export button once the course has loaded', async () => {
    await setup('1');
    fixture.detectChanges();

    const btn = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="export-pdf-button"] button',
    );
    expect(btn?.hasAttribute('disabled')).toBeFalse();
  });
});
