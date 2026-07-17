import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { PublishStatus } from '@core/models/publish-status.model';
import { PublishStatusService } from '@core/services/publish-status.service';
import { PublishStatusList } from './publish-status-list';

describe('PublishStatusList', () => {
  let fixture: ComponentFixture<PublishStatusList>;
  let service: jasmine.SpyObj<PublishStatusService>;
  let confirmationService: ConfirmationService;
  let router: Router;

  const statuses: PublishStatus[] = [
    {
      pkid: 1,
      description: '草稿',
      isDraft: true,
      isPublished: false,
      isDiscontinued: false,
      courseCount: 0,
      promotionCount: 0,
    },
    {
      pkid: 2,
      description: '已發布',
      isDraft: false,
      isPublished: true,
      isDiscontinued: false,
      courseCount: 12,
      promotionCount: 3,
    },
  ];

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<PublishStatusService>('PublishStatusService', [
      'query',
      'delete',
    ]);
    service.query.and.returnValue(of(statuses));
    service.delete.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [PublishStatusList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
        { provide: PublishStatusService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PublishStatusList);
    confirmationService = TestBed.inject(ConfirmationService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => sessionStorage.clear());

  it('loads statuses on init and renders one row per status', () => {
    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledTimes(1);
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[1].textContent).toContain('已發布');
    expect(rows[1].textContent).toContain('12'); // courseCount
  });

  it('sends the keyword + flag filters to the API', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: {
        keyword: string | null;
        isDraft: boolean | null;
        isPublished: boolean | null;
        isDiscontinued: boolean | null;
      };
      search: () => void;
    };

    component.filters.keyword = '發布';
    component.filters.isPublished = true;
    component.search();

    expect(service.query).toHaveBeenCalledWith({
      keyword: '發布',
      isDraft: null,
      isPublished: true,
      isDiscontinued: null,
    });
  });

  it('persists filters to session storage and restores them on init', () => {
    sessionStorage.setItem(
      'publish-status-list-filters',
      JSON.stringify({ keyword: '草稿', isDraft: true }),
    );

    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ keyword: '草稿', isDraft: true }),
    );
  });

  it('clears the filters and re-queries when reset', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null; isDraft: boolean | null };
      resetFilters: () => void;
    };

    component.filters.keyword = '草稿';
    component.filters.isDraft = true;
    component.resetFilters();

    expect(component.filters.keyword).toBeNull();
    expect(service.query).toHaveBeenCalledWith({
      keyword: null,
      isDraft: null,
      isPublished: null,
      isDiscontinued: null,
    });
  });

  it('navigates to the add, view and edit routes', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      add: () => void;
      view: (s: PublishStatus) => void;
      edit: (s: PublishStatus) => void;
    };

    component.add();
    expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses/new']);

    component.view(statuses[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses', 1]);

    component.edit(statuses[1]);
    expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses', 2, 'edit']);
  });

  it('deletes a status after the confirmation is accepted, then refreshes the list', fakeAsync(() => {
    fixture.detectChanges();
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (s: PublishStatus) => void;
    };
    component.confirmDelete(statuses[0]);
    tick();

    expect(service.delete).toHaveBeenCalledWith(1);
    expect(service.query).toHaveBeenCalledTimes(2); // initial load + refresh
  }));

  it('explains the 409 when the status is still referenced by a course or promotion', fakeAsync(() => {
    fixture.detectChanges();
    service.delete.and.returnValue(throwError(() => ({ status: 409 })));
    const addSpy = spyOn(TestBed.inject(MessageService), 'add');
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (s: PublishStatus) => void;
    };
    component.confirmDelete(statuses[1]);
    tick();

    expect(addSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        severity: 'error',
        detail: '此發布狀態已被課程或活動使用，無法刪除。',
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
