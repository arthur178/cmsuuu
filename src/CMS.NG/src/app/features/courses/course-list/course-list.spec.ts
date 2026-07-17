import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { Course } from '@core/models/course.model';
import { CourseService } from '@core/services/course.service';
import { LookupService } from '@core/services/lookup.service';
import { CourseList } from './course-list';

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
    certificationPkids: [],
    certificationNames: [],
    jobCategoryPkids: [],
    jobCategoryNames: [],
    faqCount: 0,
    relatedLinkCount: 0,
    hotCourseCount: 0,
    recommCount: 0,
    certificationCount: 0,
    jobCategoryCount: 0,
    ...overrides,
  };
}

describe('CourseList', () => {
  let fixture: ComponentFixture<CourseList>;
  let service: jasmine.SpyObj<CourseService>;
  let lookupService: jasmine.SpyObj<LookupService>;
  let confirmationService: ConfirmationService;
  let router: Router;

  /** Free to delete — no child rows. List rows carry empty n-n lists (populated only on GET-by-pkid). */
  const free = course({ pkid: 1, certificationPkids: [], jobCategoryPkids: [] });
  /** Referenced by a CourseRecomm row (no FK in the DB) — the API refuses to delete it. */
  const referenced = course({
    pkid: 2,
    courseId: 'AZ-204',
    title: 'Azure 開發',
    courseGroup: null,
    courseGroupPkid: null,
    recommCount: 3,
  });

  // NOTE: no sessionStorage.clear() here — tests seed storage before calling setup(), and afterEach
  // already clears it. Clearing here would wipe the very state those tests are asserting on.
  async function setup(queryParams: Record<string, string> = {}): Promise<void> {
    service = jasmine.createSpyObj<CourseService>('CourseService', [
      'query',
      'delete',
      'getByPkid',
      'update',
    ]);
    service.query.and.returnValue(of([free, referenced]));
    service.delete.and.returnValue(of(void 0));
    // GET-by-pkid returns the authoritative record WITH its n-n assignments; update echoes a row back.
    service.getByPkid.and.returnValue(of(course({ pkid: 1, certificationPkids: [11], jobCategoryPkids: [3] })));
    service.update.and.returnValue(of(course({ pkid: 1, title: 'updated' })));

    lookupService = jasmine.createSpyObj<LookupService>('LookupService', [
      'getPartners',
      'getCourseGroups',
      'getPublishStatuses',
    ]);
    lookupService.getPartners.and.returnValue(of([{ pkid: 1, label: 'Microsoft微軟' }]));
    lookupService.getCourseGroups.and.returnValue(of([{ pkid: 3, label: '雲端運算' }]));
    lookupService.getPublishStatuses.and.returnValue(of([{ pkid: 2, label: '上架中' }]));

    await TestBed.configureTestingModule({
      imports: [CourseList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
        { provide: CourseService, useValue: service },
        { provide: LookupService, useValue: lookupService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (key: string) => queryParams[key] ?? null },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseList);
    confirmationService = TestBed.inject(ConfirmationService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  afterEach(() => sessionStorage.clear());

  it('loads the three lookups, then the courses', async () => {
    await setup();
    fixture.detectChanges();

    expect(lookupService.getPartners).toHaveBeenCalled();
    expect(lookupService.getCourseGroups).toHaveBeenCalled();
    expect(lookupService.getPublishStatuses).toHaveBeenCalled();
    expect(service.query).toHaveBeenCalledTimes(1);

    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
  });

  it('renders FK labels from the nav objects, not raw pkids', async () => {
    await setup();
    fixture.detectChanges();

    const firstRow = (fixture.nativeElement as HTMLElement).querySelector('tbody tr')!;
    expect(firstRow.textContent).toContain('Microsoft微軟');
    expect(firstRow.textContent).toContain('雲端運算');
    expect(firstRow.textContent).toContain('上架中');
  });

  it('renders a dash when the course has no group (nullable FK)', async () => {
    await setup();
    fixture.detectChanges();

    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(rows[1].textContent).toContain('—');
  });

  it('disables the delete button for a referenced course', async () => {
    await setup();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const freeBtn = el.querySelector('[data-testid="delete-1"] button') as HTMLButtonElement;
    const refBtn = el.querySelector('[data-testid="delete-2"] button') as HTMLButtonElement;

    expect(freeBtn.disabled).toBeFalse();
    expect(refBtn.disabled).toBeTrue();
  });

  it('serializes date filters with local components, not UTC', async () => {
    await setup();
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { scheduleOnFrom: Date | null; keyword: string | null };
      search: () => void;
    };

    // Local midnight — toISOString() would report 2026-07-13 for a UTC+8 user.
    component.filters.scheduleOnFrom = new Date(2026, 6, 14);
    component.search();

    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ scheduleOnFrom: '2026-07-14' }),
    );
  });

  it('applies an incoming partnerPkid query param over saved filters', async () => {
    sessionStorage.setItem('course-list-filters', JSON.stringify({ keyword: 'stale' }));
    await setup({ partnerPkid: '1' });
    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ partnerPkid: 1, keyword: null }),
    );
  });

  it('restores saved filters when no query param is present', async () => {
    sessionStorage.setItem('course-list-filters', JSON.stringify({ keyword: 'azure' }));
    await setup();
    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: 'azure' }));
  });

  it('navigates to the add, view and edit routes', async () => {
    await setup();
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      add: () => void;
      view: (c: Course) => void;
      edit: (c: Course) => void;
    };

    component.add();
    expect(router.navigate).toHaveBeenCalledWith(['/courses/new']);

    component.view(free);
    expect(router.navigate).toHaveBeenCalledWith(['/courses', 1]);

    component.edit(referenced);
    expect(router.navigate).toHaveBeenCalledWith(['/courses', 2, 'edit']);
  });

  it('deletes an unreferenced course after confirmation, then refreshes', fakeAsync(async () => {
    await setup();
    fixture.detectChanges();
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    (fixture.componentInstance as unknown as { confirmDelete: (c: Course) => void }).confirmDelete(
      free,
    );
    tick();

    expect(service.delete).toHaveBeenCalledWith(1);
    expect(service.query).toHaveBeenCalledTimes(2);
  }));

  it('explains the 409 when the course is still referenced', fakeAsync(async () => {
    await setup();
    fixture.detectChanges();
    service.delete.and.returnValue(throwError(() => ({ status: 409 })));
    const addSpy = spyOn(TestBed.inject(MessageService), 'add');
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    (fixture.componentInstance as unknown as { confirmDelete: (c: Course) => void }).confirmDelete(
      referenced,
    );
    tick();

    expect(addSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        severity: 'error',
        detail: '此課程已被課程問答、相關連結、熱門課程或推薦課程使用，無法刪除。',
      }),
    );
  }));

  it('surfaces an error toast when the query fails', async () => {
    await setup();
    service.query.and.returnValue(throwError(() => new Error('boom')));
    const addSpy = spyOn(TestBed.inject(MessageService), 'add');

    fixture.detectChanges();

    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
  });

  // ---------- Inline editing ----------

  interface EditHost {
    startEdit: (c: Course, f: string) => void;
    commit: (c: Course, f: string) => void;
    isEditing: (c: Course, f: string) => boolean;
    editing: () => { pkid: number; field: string } | null;
    editError: () => string | null;
    editValue: unknown;
    courses: () => Course[];
  }

  describe('inline editing', () => {
    const host = (): EditHost => fixture.componentInstance as unknown as EditHost;
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const cell = (field: string, pkid = 1): HTMLElement =>
      el().querySelector<HTMLElement>(`[data-testid="cell-${field}-${pkid}"]`)!;

    it('enters edit mode on double-click, but NOT on single-click', async () => {
      await setup();
      fixture.detectChanges();

      // Single click does nothing.
      cell('title').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();
      expect(host().editing()).toBeNull();
      expect(el().querySelector('[data-testid="editor-title-1"]')).toBeNull();

      // Double click opens the editor.
      cell('title').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();
      expect(host().editing()).toEqual({ pkid: 1, field: 'title' });
      expect(el().querySelector('[data-testid="editor-title-1"]')).not.toBeNull();
    });

    it('does not make the three read-only columns editable', async () => {
      await setup();
      fixture.detectChanges();

      for (const field of ['pkid', 'partner', 'courseGroup']) {
        cell(field).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        fixture.detectChanges();

        expect(host().editing()).withContext(field).toBeNull();
        expect(el().querySelector(`[data-testid="editor-${field}-1"]`)).toBeNull();
      }
    });

    it('persists via the update endpoint when the editor blurs — re-reading n-n first', async () => {
      await setup();
      fixture.detectChanges();

      cell('title').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();

      host().editValue = 'New Title';
      const input = el().querySelector<HTMLInputElement>('[data-testid="editor-title-1"]')!;
      input.dispatchEvent(new FocusEvent('blur'));

      // Full record is re-read so the n-n lists survive the update's delete-then-reinsert.
      expect(service.getByPkid).toHaveBeenCalledWith(1);
      expect(service.update).toHaveBeenCalledWith(
        jasmine.objectContaining({ pkid: 1, title: 'New Title', certificationPkids: [11], jobCategoryPkids: [3] }),
      );
      // The returned row replaces the local one; edit mode closes.
      expect(host().courses().find((c) => c.pkid === 1)?.title).toBe('updated');
      expect(host().editing()).toBeNull();
    });

    it('blocks a cleared required field and stays in edit mode without calling update', async () => {
      await setup();
      fixture.detectChanges();

      host().startEdit(free, 'title');
      host().editValue = '   ';
      host().commit(free, 'title');

      expect(host().editError()).toContain('必填');
      expect(host().isEditing(free, 'title')).toBeTrue();
      expect(service.update).not.toHaveBeenCalled();
      expect(service.getByPkid).not.toHaveBeenCalled();
    });

    it('blocks a negative number', async () => {
      await setup();
      fixture.detectChanges();

      host().startEdit(free, 'hour');
      host().editValue = -5;
      host().commit(free, 'hour');

      expect(host().editError()).toContain('負');
      expect(service.update).not.toHaveBeenCalled();
    });

    it('blocks a non-numeric value', async () => {
      await setup();
      fixture.detectChanges();

      host().startEdit(free, 'listPrice');
      host().editValue = 'abc';
      host().commit(free, 'listPrice');

      expect(host().editError()).toBeTruthy();
      expect(service.update).not.toHaveBeenCalled();
    });

    it('blocks an invalid date', async () => {
      await setup();
      fixture.detectChanges();

      host().startEdit(free, 'scheduleOn');
      host().editValue = new Date('not-a-date');
      host().commit(free, 'scheduleOn');

      expect(host().editError()).toContain('日期');
      expect(service.update).not.toHaveBeenCalled();
    });

    it('blocks 上架日期 later than 下架日期', async () => {
      await setup();
      fixture.detectChanges();

      // free.scheduleOff is 2036-07-14.
      host().startEdit(free, 'scheduleOn');
      host().editValue = new Date(2037, 0, 1);
      host().commit(free, 'scheduleOn');

      expect(host().editError()).toContain('不可晚於');
      expect(service.update).not.toHaveBeenCalled();
    });

    it('blocks 下架日期 earlier than 上架日期', async () => {
      await setup();
      fixture.detectChanges();

      // free.scheduleOn is 2026-07-14.
      host().startEdit(free, 'scheduleOff');
      host().editValue = new Date(2000, 0, 1);
      host().commit(free, 'scheduleOff');

      expect(host().editError()).toContain('不可早於');
      expect(service.update).not.toHaveBeenCalled();
    });

    it('accepts 上架日期 equal to 下架日期 (boundary is inclusive)', async () => {
      await setup();
      fixture.detectChanges();

      // free.scheduleOff is 2036-07-14 — set 上架日期 to the same day.
      host().startEdit(free, 'scheduleOn');
      host().editValue = new Date(2036, 6, 14);
      host().commit(free, 'scheduleOn');

      expect(service.update).toHaveBeenCalledWith(
        jasmine.objectContaining({ scheduleOn: '2036-07-14' }),
      );
    });

    it('reverts to the previous value and surfaces an error when the save fails', async () => {
      await setup();
      fixture.detectChanges();
      service.update.and.returnValue(throwError(() => new Error('boom')));
      const addSpy = spyOn(TestBed.inject(MessageService), 'add');

      host().startEdit(free, 'title');
      host().editValue = 'Doomed Title';
      host().commit(free, 'title');

      // Row keeps its original value; edit mode closes; error toast shown.
      expect(host().courses().find((c) => c.pkid === 1)?.title).toBe('Azure 系統管理');
      expect(host().editing()).toBeNull();
      expect(addSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '儲存失敗，已還原。' }),
      );
    });
  });
});
