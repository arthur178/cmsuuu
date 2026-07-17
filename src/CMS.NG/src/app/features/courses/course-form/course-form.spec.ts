import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { Course, CourseRequest } from '@core/models/course.model';
import { CourseService } from '@core/services/course.service';
import { LookupService } from '@core/services/lookup.service';
import { CourseForm } from './course-form';

interface FormInternals {
  form: {
    patchValue: (v: Record<string, unknown>) => void;
    getRawValue: () => Record<string, unknown>;
    controls: Record<string, { value: unknown; setValue: (v: unknown) => void }>;
    invalid: boolean;
  };
  save: () => void;
  isEdit: () => boolean;
}

const azure: Course = {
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
  scheduleOff: '2030-01-31',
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
};

describe('CourseForm', () => {
  let fixture: ComponentFixture<CourseForm>;
  let service: jasmine.SpyObj<CourseService>;
  let lookupService: jasmine.SpyObj<LookupService>;
  let router: Router;

  async function setup(pkid: string | null): Promise<void> {
    service = jasmine.createSpyObj<CourseService>('CourseService', [
      'getByPkid',
      'create',
      'update',
    ]);
    service.getByPkid.and.returnValue(of(azure));
    service.create.and.returnValue(of({ ...azure, pkid: 5 }));
    service.update.and.returnValue(of(azure));

    lookupService = jasmine.createSpyObj<LookupService>('LookupService', [
      'getPartners',
      'getCourseGroups',
      'getPublishStatuses',
      'getCertifications',
      'getJobCategories',
    ]);
    lookupService.getPartners.and.returnValue(of([{ pkid: 1, label: 'Microsoft微軟' }]));
    lookupService.getCourseGroups.and.returnValue(of([{ pkid: 3, label: '雲端運算' }]));
    lookupService.getPublishStatuses.and.returnValue(of([{ pkid: 2, label: '上架中' }]));
    lookupService.getCertifications.and.returnValue(
      of([{ pkid: 11, label: 'Microsoft微軟 — Azure Administrator' }]),
    );
    lookupService.getJobCategories.and.returnValue(of([{ pkid: 3, label: '系統管理' }]));

    await TestBed.configureTestingModule({
      imports: [CourseForm],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: CourseService, useValue: service },
        { provide: LookupService, useValue: lookupService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: (key: string) => (key === 'pkid' ? pkid : null) } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseForm);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  /** Assert the action toolbar is pinned (sticky) and still holds Save + Cancel. */
  function expectPinnedToolbar(): void {
    const el = fixture.nativeElement as HTMLElement;
    const toolbar = el.querySelector<HTMLElement>('[data-testid="form-toolbar"]');

    expect(toolbar).not.toBeNull();
    expect(toolbar!.classList).toContain('course-form__toolbar');

    // The sticky styling is actually applied — not merely a class name on the element.
    const style = getComputedStyle(toolbar!);
    expect(style.position).toBe('sticky');
    expect(style.top).toBe('0px');

    // Save + Cancel live inside the pinned toolbar, so they stay visible while the body scrolls.
    expect(toolbar!.querySelector('[data-testid="save-button"]')).not.toBeNull();
    expect(toolbar!.querySelector('[data-testid="cancel-button"]')).not.toBeNull();
  }

  /** Fill every required control so the form is valid. */
  function fillRequired(component: FormInternals): void {
    component.form.patchValue({
      title: 'Azure 系統管理',
      courseId: 'AZ-104',
      prodCourseId: 'P-AZ-104',
      friendlyUrl: 'az-104',
      displayOrder: 1,
      partnerPkid: 1,
      publishStatusPkid: 2,
      scheduleOn: new Date(2026, 6, 14),
      hour: 21,
      listPrice: 18000,
      learningCredit: 3.5,
    });
  }

  // ---------- Add ----------

  describe('add mode', () => {
    beforeEach(async () => await setup(null));

    it('pins the action toolbar (sticky) with Save/Cancel present', () => {
      fixture.detectChanges();
      expectPinnedToolbar();
    });

    it('loads all five lookups in parallel and does not fetch a record', () => {
      fixture.detectChanges();

      expect(lookupService.getPartners).toHaveBeenCalled();
      expect(lookupService.getCourseGroups).toHaveBeenCalled();
      expect(lookupService.getPublishStatuses).toHaveBeenCalled();
      expect(lookupService.getCertifications).toHaveBeenCalled();
      expect(lookupService.getJobCategories).toHaveBeenCalled();
      expect(service.getByPkid).not.toHaveBeenCalled();
    });

    it('does not submit an empty form', () => {
      fixture.detectChanges();
      (fixture.componentInstance as unknown as FormInternals).save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('requires the partner (NOT NULL) but not the course group (nullable)', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      fillRequired(component);
      component.form.patchValue({ partnerPkid: null });
      component.save();
      expect(service.create).not.toHaveBeenCalled();

      component.form.patchValue({ partnerPkid: 1, courseGroupPkid: null });
      component.save();
      expect(service.create).toHaveBeenCalled();
    });

    it('defaults ScheduleOff to ScheduleOn + 10 years', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.controls['scheduleOn'].setValue(new Date(2026, 6, 14));

      const off = component.form.controls['scheduleOff'].value as Date;
      expect(off.getFullYear()).toBe(2036);
      expect(off.getMonth()).toBe(6);
      expect(off.getDate()).toBe(14);
    });

    it('serializes dates with local components — no UTC day shift', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      fillRequired(component);
      component.save();

      const request = service.create.calls.mostRecent().args[0] as CourseRequest;
      expect(request.scheduleOn).toBe('2026-07-14');
      expect(request.scheduleOff).toBe('2036-07-14');
    });

    it('sends null for an unselected course group, not 0 or undefined', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      fillRequired(component);
      component.save();

      const request = service.create.calls.mostRecent().args[0] as CourseRequest;
      expect(request.courseGroupPkid).toBeNull();
    });

    it('sends the two n-n pkid lists', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      fillRequired(component);
      component.form.patchValue({ certificationPkids: [11], jobCategoryPkids: [3] });
      component.save();

      const request = service.create.calls.mostRecent().args[0] as CourseRequest;
      expect(request.certificationPkids).toEqual([11]);
      expect(request.jobCategoryPkids).toEqual([3]);
      expect(router.navigate).toHaveBeenCalledWith(['/courses']);
    });
  });

  // ---------- Edit ----------

  describe('edit mode', () => {
    beforeEach(async () => await setup('1'));

    it('pins the action toolbar (sticky) with Save/Cancel present', () => {
      fixture.detectChanges();
      expectPinnedToolbar();
    });

    it('loads the course and patches every field, including both n-n lists', () => {
      fixture.detectChanges();

      expect(service.getByPkid).toHaveBeenCalledWith(1);

      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeTrue();

      const value = component.form.getRawValue();
      expect(value['title']).toBe('Azure 系統管理');
      expect(value['courseGroupPkid']).toBe(3);
      expect(value['certificationPkids']).toEqual([11]);
      expect(value['jobCategoryPkids']).toEqual([3]);
    });

    /**
     * The stored ScheduleOff (2030-01-31) is NOT ScheduleOn + 10 years. If the auto-default
     * subscription fired during patching, it would have been clobbered to 2036-07-14.
     */
    it('keeps the stored ScheduleOff instead of the +10y default', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      const off = component.form.controls['scheduleOff'].value as Date;
      expect(off.getFullYear()).toBe(2030);
      expect(off.getMonth()).toBe(0);
      expect(off.getDate()).toBe(31);
    });

    it('updates the course with the pkid in the body and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ title: 'Azure 系統管理（更新）' });
      component.save();

      const request = service.update.calls.mostRecent().args[0] as CourseRequest;
      expect(request.pkid).toBe(1);
      expect(request.title).toBe('Azure 系統管理（更新）');
      expect(request.scheduleOn).toBe('2026-07-14');
      expect(request.scheduleOff).toBe('2030-01-31');
      expect(router.navigate).toHaveBeenCalledWith(['/courses']);
    });
  });
});
