import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { Course } from '@core/models/course.model';
import { CourseService } from '@core/services/course.service';
import { CourseSheet } from './course-sheet';

function course(overrides: Partial<Course> = {}): Course {
  return {
    pkid: 7,
    title: 'Azure 系統管理',
    officialTitle: null,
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
    material: null,
    objective: '學會管理 Azure',
    target: null,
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

describe('CourseSheet', () => {
  let fixture: ComponentFixture<CourseSheet>;
  let service: jasmine.SpyObj<CourseService>;

  async function setup(pkid: string, data: Course = course()): Promise<void> {
    // Guard against a real Save-as-PDF dialog popping during the test run.
    spyOn(window, 'print');

    service = jasmine.createSpyObj<CourseService>('CourseService', ['getByPkid']);
    service.getByPkid.and.returnValue(of(data));

    await TestBed.configureTestingModule({
      imports: [CourseSheet],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: CourseService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['pkid', pkid]]) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseSheet);
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('loads the course by pkid and renders the buyer sheet', async () => {
    await setup('7');
    fixture.detectChanges();

    expect(service.getByPkid).toHaveBeenCalledWith(7);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="course-sheet"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="sheet-title"]')?.textContent).toContain('Azure 系統管理');
  });

  it('shows the customer-facing partner name, never the internal one', async () => {
    await setup('7');
    fixture.detectChanges();

    expect(text()).toContain('Microsoft');
    expect(text()).not.toContain('Microsoft微軟');
  });

  it('renders zero internal fields', async () => {
    await setup('7');
    fixture.detectChanges();

    const body = text();
    // Internal codes / order / publish status must never appear.
    expect(body).not.toContain('P-AZ-104'); // prodCourseId
    expect(body).not.toContain('az-104'); // friendlyUrl
    expect(body).not.toContain('上架中'); // publishStatus.description
    expect(body).not.toContain('主代碼');
    expect(body).not.toContain('簡介代碼');
  });

  it('formats price/credit/canRepeat like the admin view', async () => {
    await setup('7', course({ listPrice: 18000, learningCredit: 3.5, canRepeat: false }));
    fixture.detectChanges();

    const body = text();
    expect(body).toContain('18,000');
    expect(body).toContain('3.5');
    expect(body).toContain('否');
  });

  it('omits empty optional fields', async () => {
    await setup('7', course({ outline: null, objective: null }));
    fixture.detectChanges();

    const body = text();
    expect(body).not.toContain('課程大綱');
    expect(body).not.toContain('課程目標');
  });

  it('sets document.title to the sanitized course title', async () => {
    await setup('7', course({ title: 'AZ-104: Azure / 管理' }));
    fixture.detectChanges();

    expect(document.title).toBe('AZ-104 Azure 管理');
  });

  it('falls back to a default document title when the title sanitizes to empty', async () => {
    await setup('7', course({ title: '///' }));
    fixture.detectChanges();

    expect(document.title).toBe('課程資料');
  });

  it('triggers the browser print dialog once the sheet has rendered', async () => {
    await setup('7');
    fixture.detectChanges();
    // The component schedules print on a 0ms timer registered during detectChanges;
    // this later macrotask resolves after it has fired (same-delay timers run FIFO).
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(window.print).toHaveBeenCalledTimes(1);
  });
});
