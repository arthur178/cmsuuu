import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AppUser } from '@core/models/app-user.model';
import { AppUserService } from '@core/services/app-user.service';
import { AppUserDetail } from './app-user-detail';

describe('AppUserDetail', () => {
  let fixture: ComponentFixture<AppUserDetail>;
  let service: jasmine.SpyObj<AppUserService>;
  let confirmationService: ConfirmationService;
  let router: Router;

  const user: AppUser = {
    pkid: 1,
    userId: 'helen',
    userName: 'Helen',
    isActive: true,
    passwordUpdatedTime: null,
    roleCount: 2,
    roles: [
      { pkid: 5, roleId: 'Admin', roleName: 'Administrator', permissionLevel: 1, description: null, userCount: 0, users: [] },
      { pkid: 6, roleId: 'User', roleName: 'User', permissionLevel: 100, description: null, userCount: 0, users: [] },
    ],
  };

  async function setup(pkid: string): Promise<void> {
    service = jasmine.createSpyObj<AppUserService>('AppUserService', ['getByPkid', 'resetPassword']);
    service.getByPkid.and.returnValue(of(user));
    service.resetPassword.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [AppUserDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
        { provide: AppUserService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['pkid', pkid]]) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppUserDetail);
    confirmationService = TestBed.inject(ConfirmationService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  it('loads the user by pkid and renders its fields', async () => {
    await setup('1');
    fixture.detectChanges();

    expect(service.getByPkid).toHaveBeenCalledWith(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-userId"]')?.textContent).toContain('helen');
    expect(el.querySelector('[data-testid="view-userName"]')?.textContent).toContain('Helen');
  });

  it('lists the roles assigned to the user', async () => {
    await setup('1');
    fixture.detectChanges();

    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('.role-list__item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Administrator (Admin)');
    expect(items[1].textContent).toContain('User (User)');
  });

  it('resets the password after confirmation and reloads', fakeAsync(async () => {
    await setup('1');
    fixture.detectChanges();
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    (fixture.componentInstance as unknown as { confirmResetPassword: () => void }).confirmResetPassword();
    tick();

    expect(service.resetPassword).toHaveBeenCalledWith(1);
    expect(service.getByPkid).toHaveBeenCalledTimes(2); // initial load + reload
  }));

  it('navigates to the edit page', async () => {
    await setup('1');
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { edit: () => void }).edit();

    expect(router.navigate).toHaveBeenCalledWith(['/app-users', 1, 'edit']);
  });
});
