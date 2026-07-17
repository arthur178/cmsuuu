import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { Partner } from '@core/models/partner.model';
import { PartnerService } from '@core/services/partner.service';
import { PartnerList } from './partner-list';

describe('PartnerList', () => {
  let fixture: ComponentFixture<PartnerList>;
  let service: jasmine.SpyObj<PartnerService>;
  let confirmationService: ConfirmationService;
  let router: Router;

  const partners: Partner[] = [
    {
      pkid: 1,
      name: 'Microsoft',
      appKey: 'MS',
      nameOnPartnerMenu: 'Microsoft 課程',
      nameOnCourseDetailPage: 'Microsoft',
      displayOrder: 1,
      imageFilename: 'ms.png',
      courseCount: 40,
      certificationCount: 6,
      courseGroupCount: 3,
      promotionCount: 2,
      seminarCount: 1,
    },
    {
      pkid: 2,
      name: 'Cisco',
      appKey: 'CSCO',
      nameOnPartnerMenu: 'Cisco 課程',
      nameOnCourseDetailPage: 'Cisco',
      displayOrder: 2,
      imageFilename: null,
      courseCount: 0,
      certificationCount: 0,
      courseGroupCount: 0,
      promotionCount: 0,
      seminarCount: 0,
    },
  ];

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<PartnerService>('PartnerService', ['query', 'delete']);
    service.query.and.returnValue(of(partners));
    service.delete.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [PartnerList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
        { provide: PartnerService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PartnerList);
    confirmationService = TestBed.inject(ConfirmationService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => sessionStorage.clear());

  it('loads partners on init and renders one row per partner', () => {
    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledTimes(1);
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Microsoft');
    expect(rows[0].textContent).toContain('MS');
    expect(rows[0].textContent).toContain('40'); // courseCount
  });

  it('sends the keyword filter to the API', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null };
      search: () => void;
    };

    component.filters.keyword = 'micro';
    component.search();

    expect(service.query).toHaveBeenCalledWith({ keyword: 'micro' });
  });

  it('persists filters to session storage and restores them on init', () => {
    sessionStorage.setItem('partner-list-filters', JSON.stringify({ keyword: 'cisco' }));

    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: 'cisco' }));
  });

  it('clears the filters and re-queries when reset', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null };
      resetFilters: () => void;
    };

    component.filters.keyword = 'micro';
    component.resetFilters();

    expect(component.filters.keyword).toBeNull();
    expect(service.query).toHaveBeenCalledWith({ keyword: null });
  });

  it('navigates to the add, view and edit routes', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      add: () => void;
      view: (p: Partner) => void;
      edit: (p: Partner) => void;
    };

    component.add();
    expect(router.navigate).toHaveBeenCalledWith(['/partners/new']);

    component.view(partners[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/partners', 1]);

    component.edit(partners[1]);
    expect(router.navigate).toHaveBeenCalledWith(['/partners', 2, 'edit']);
  });

  it('deletes an unused partner after the confirmation is accepted, then refreshes', fakeAsync(() => {
    fixture.detectChanges();
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (p: Partner) => void;
    };
    component.confirmDelete(partners[1]);
    tick();

    expect(service.delete).toHaveBeenCalledWith(2);
    expect(service.query).toHaveBeenCalledTimes(2); // initial load + refresh
  }));

  it('explains the 409 when the partner is still referenced', fakeAsync(() => {
    fixture.detectChanges();
    service.delete.and.returnValue(throwError(() => ({ status: 409 })));
    const addSpy = spyOn(TestBed.inject(MessageService), 'add');
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (p: Partner) => void;
    };
    component.confirmDelete(partners[0]);
    tick();

    expect(addSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        severity: 'error',
        detail: '此合作廠商已被課程、認證、課程群組、活動或說明會使用，無法刪除。',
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
