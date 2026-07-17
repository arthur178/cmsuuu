import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AppUser } from '@core/models/app-user.model';
import { AppUserService } from '@core/services/app-user.service';
import { LookupService } from '@core/services/lookup.service';
import { AppUserList } from './app-user-list';

describe('AppUserList', () => {
  let fixture: ComponentFixture<AppUserList>;
  let service: jasmine.SpyObj<AppUserService>;
  let lookupService: jasmine.SpyObj<LookupService>;
  let confirmationService: ConfirmationService;
  let router: Router;

  const users: AppUser[] = [
    {
      pkid: 1,
      userId: 'helen',
      userName: 'Helen',
      isActive: true,
      passwordUpdatedTime: null,
      roleCount: 3,
      roles: [],
    },
    {
      pkid: 2,
      userId: 'miles',
      userName: 'Miles Sun',
      isActive: false,
      passwordUpdatedTime: null,
      roleCount: 1,
      roles: [],
    },
  ];

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<AppUserService>('AppUserService', ['query', 'delete']);
    service.query.and.returnValue(of(users));
    service.delete.and.returnValue(of(void 0));

    lookupService = jasmine.createSpyObj<LookupService>('LookupService', ['getAppRoles']);
    lookupService.getAppRoles.and.returnValue(of([{ pkid: 5, label: 'Administrator (Admin)' }]));

    await TestBed.configureTestingModule({
      imports: [AppUserList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
        { provide: AppUserService, useValue: service },
        { provide: LookupService, useValue: lookupService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppUserList);
    confirmationService = TestBed.inject(ConfirmationService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => sessionStorage.clear());

  it('loads users on init and renders one row per user', () => {
    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(lookupService.getAppRoles).toHaveBeenCalled();
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('helen');
    expect(rows[0].textContent).toContain('Helen');
  });

  it('sends the keyword + isActive + role filters to the API', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null; isActive: boolean | null; rolePkid: number | null };
      search: () => void;
    };

    component.filters.keyword = 'helen';
    component.filters.isActive = true;
    component.filters.rolePkid = 5;
    component.search();

    expect(service.query).toHaveBeenCalledWith({ keyword: 'helen', isActive: true, rolePkid: 5 });
  });

  it('persists filters to session storage and restores them on init', () => {
    sessionStorage.setItem('app-user-list-filters', JSON.stringify({ keyword: 'miles' }));

    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: 'miles' }));
    expect(JSON.parse(sessionStorage.getItem('app-user-list-filters')!).keyword).toBe('miles');
  });

  it('clears the filters and re-queries when reset', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null };
      resetFilters: () => void;
    };

    component.filters.keyword = 'helen';
    component.resetFilters();

    expect(component.filters.keyword).toBeNull();
    expect(service.query).toHaveBeenCalledWith({ keyword: null, isActive: null, rolePkid: null });
  });

  it('navigates to the add, view and edit routes', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      add: () => void;
      view: (u: AppUser) => void;
      edit: (u: AppUser) => void;
    };

    component.add();
    expect(router.navigate).toHaveBeenCalledWith(['/app-users/new']);

    component.view(users[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/app-users', 1]);

    component.edit(users[1]);
    expect(router.navigate).toHaveBeenCalledWith(['/app-users', 2, 'edit']);
  });

  it('deletes a user after the confirmation is accepted, then refreshes the list', fakeAsync(() => {
    fixture.detectChanges();
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (u: AppUser) => void;
    };
    component.confirmDelete(users[0]);
    tick();

    expect(service.delete).toHaveBeenCalledWith(1);
    expect(service.query).toHaveBeenCalledTimes(2); // initial load + refresh
  }));

  it('surfaces an error toast when the query fails', () => {
    service.query.and.returnValue(throwError(() => new Error('boom')));
    const messageService = TestBed.inject(MessageService);
    const addSpy = spyOn(messageService, 'add');

    fixture.detectChanges();

    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
  });
});
