import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AppRole } from '@core/models/app-role.model';
import { AppRoleService } from '@core/services/app-role.service';
import { AppRoleList } from './app-role-list';

describe('AppRoleList', () => {
  let fixture: ComponentFixture<AppRoleList>;
  let service: jasmine.SpyObj<AppRoleService>;
  let confirmationService: ConfirmationService;
  let router: Router;

  const roles: AppRole[] = [
    {
      pkid: 1,
      roleId: 'Admin',
      roleName: 'Administrator',
      permissionLevel: 1,
      description: '系統管理員',
      userCount: 3,
      users: [],
    },
    {
      pkid: 2,
      roleId: 'User',
      roleName: 'User',
      permissionLevel: 100,
      description: '一般使用者',
      userCount: 9,
      users: [],
    },
  ];

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<AppRoleService>('AppRoleService', ['query', 'delete']);
    service.query.and.returnValue(of(roles));
    service.delete.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [AppRoleList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
        { provide: AppRoleService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppRoleList);
    confirmationService = TestBed.inject(ConfirmationService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => sessionStorage.clear());

  it('loads roles on init and renders one row per role', () => {
    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledTimes(1);
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Admin');
    expect(rows[0].textContent).toContain('Administrator');
    expect(rows[0].textContent).toContain('3'); // userCount
  });

  it('sends the keyword + permission level filters to the API', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null; permissionLevelFrom: number | null; permissionLevelTo: number | null };
      search: () => void;
    };

    component.filters.keyword = 'admin';
    component.filters.permissionLevelFrom = 1;
    component.filters.permissionLevelTo = 50;
    component.search();

    expect(service.query).toHaveBeenCalledWith({
      keyword: 'admin',
      permissionLevelFrom: 1,
      permissionLevelTo: 50,
    });
  });

  it('persists filters to session storage and restores them on init', () => {
    sessionStorage.setItem('app-role-list-filters', JSON.stringify({ keyword: 'user' }));

    fixture.detectChanges();

    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ keyword: 'user' }),
    );
    expect(JSON.parse(sessionStorage.getItem('app-role-list-filters')!).keyword).toBe('user');
  });

  it('clears the filters and re-queries when reset', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      filters: { keyword: string | null };
      resetFilters: () => void;
    };

    component.filters.keyword = 'admin';
    component.resetFilters();

    expect(component.filters.keyword).toBeNull();
    expect(service.query).toHaveBeenCalledWith({
      keyword: null,
      permissionLevelFrom: null,
      permissionLevelTo: null,
    });
  });

  it('navigates to the add, view and edit routes', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      add: () => void;
      view: (r: AppRole) => void;
      edit: (r: AppRole) => void;
    };

    component.add();
    expect(router.navigate).toHaveBeenCalledWith(['/app-roles/new']);

    component.view(roles[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/app-roles', 1]);

    component.edit(roles[1]);
    expect(router.navigate).toHaveBeenCalledWith(['/app-roles', 2, 'edit']);
  });

  it('deletes a role after the confirmation is accepted, then refreshes the list', fakeAsync(() => {
    fixture.detectChanges();
    // Accept the confirmation as soon as it is requested.
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    const component = fixture.componentInstance as unknown as {
      confirmDelete: (r: AppRole) => void;
    };
    component.confirmDelete(roles[0]);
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
