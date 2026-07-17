import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { CourseGroup } from '@core/models/course-group.model';
import { CourseGroupService } from '@core/services/course-group.service';
import { CourseGroupList } from './course-group-list';

describe('CourseGroupList', () => {
  let fixture: ComponentFixture<CourseGroupList>;
  let service: jasmine.SpyObj<CourseGroupService>;
  let confirmationService: ConfirmationService;
  let router: Router;

  /** In use: 12 courses. Deleting this one would cascade — the API refuses it. */
  const inUse: CourseGroup = {
    pkid: 1,
    description: '雲端運算',
    courseCount: 12,
    partnerCourseGroupCount: 2,
  };

  /** Empty: safe to delete. */
  const empty: CourseGroup = {
    pkid: 2,
    description: '尚未使用的群組',
    courseCount: 0,
    partnerCourseGroupCount: 0,
  };

  const groups = [inUse, empty];

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<CourseGroupService>('CourseGroupService', ['query', 'delete']);
    service.query.and.returnValue(of(groups));
    service.delete.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [CourseGroupList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
        { provide: CourseGroupService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseGroupList);
    confirmationService = TestBed.inject(ConfirmationService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => sessionStorage.clear());

  it('loads groups on init and renders one row per group', () => {
    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledTimes(1);
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('雲端運算');
    expect(rows[0].textContent).toContain('12'); // courseCount
  });

  it('disables the delete button for an in-use group, and enables it for an empty one', () => {
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const inUseBtn = el.querySelector('[data-testid="delete-1"] button') as HTMLButtonElement;
    const emptyBtn = el.querySelector('[data-testid="delete-2"] button') as HTMLButtonElement;

    expect(inUseBtn.disabled).toBeTrue();
    expect(emptyBtn.disabled).toBeFalse();
  });

  it('sends the keyword filter to the API', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null };
      search: () => void;
    };

    component.filters.keyword = '雲端';
    component.search();

    expect(service.query).toHaveBeenCalledWith({ keyword: '雲端' });
  });

  it('persists filters to session storage and restores them on init', () => {
    sessionStorage.setItem('course-group-list-filters', JSON.stringify({ keyword: '資安' }));

    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: '資安' }));
  });

  it('clears the filters and re-queries when reset', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null };
      resetFilters: () => void;
    };

    component.filters.keyword = '雲端';
    component.resetFilters();

    expect(component.filters.keyword).toBeNull();
    expect(service.query).toHaveBeenCalledWith({ keyword: null });
  });

  it('navigates to the add, view and edit routes', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      add: () => void;
      view: (g: CourseGroup) => void;
      edit: (g: CourseGroup) => void;
    };

    component.add();
    expect(router.navigate).toHaveBeenCalledWith(['/course-groups/new']);

    component.view(inUse);
    expect(router.navigate).toHaveBeenCalledWith(['/course-groups', 1]);

    component.edit(empty);
    expect(router.navigate).toHaveBeenCalledWith(['/course-groups', 2, 'edit']);
  });

  it('deletes an empty group after the confirmation is accepted, then refreshes', fakeAsync(() => {
    fixture.detectChanges();
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (g: CourseGroup) => void;
    };
    component.confirmDelete(empty);
    tick();

    expect(service.delete).toHaveBeenCalledWith(2);
    expect(service.query).toHaveBeenCalledTimes(2); // initial load + refresh
  }));

  it('explains the 409 when the group is still in use', fakeAsync(() => {
    fixture.detectChanges();
    service.delete.and.returnValue(throwError(() => ({ status: 409 })));
    const addSpy = spyOn(TestBed.inject(MessageService), 'add');
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (g: CourseGroup) => void;
    };
    component.confirmDelete(inUse);
    tick();

    expect(addSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        severity: 'error',
        detail: '此課程群組已被課程或廠商課程群組使用，無法刪除。',
      }),
    );
  }));

  it('surfaces an error toast when the query fails', () => {
    service.query.and.returnValue(throwError(() => new Error('boom')));
    const addSpy = spyOn(TestBed.inject(MessageService), 'add');

    fixture.detectChanges();

    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
  });
});
