import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { MessageService } from 'primeng/api';

import { AppUser, AppUserRequest } from '@core/models/app-user.model';
import { AppUserService } from '@core/services/app-user.service';
import { LookupService } from '@core/services/lookup.service';
import { AppUserForm } from './app-user-form';

interface FormInternals {
  form: {
    controls: Record<string, { disabled: boolean }>;
    patchValue: (v: Record<string, unknown>) => void;
    getRawValue: () => AppUserRequest;
    invalid: boolean;
  };
  save: () => void;
  isEdit: () => boolean;
}

describe('AppUserForm', () => {
  let fixture: ComponentFixture<AppUserForm>;
  let service: jasmine.SpyObj<AppUserService>;
  let lookupService: jasmine.SpyObj<LookupService>;
  let router: Router;

  const user: AppUser = {
    pkid: 1,
    userId: 'helen',
    userName: 'Helen',
    isActive: true,
    passwordUpdatedTime: null,
    roleCount: 1,
    roles: [
      { pkid: 5, roleId: 'Admin', roleName: 'Administrator', permissionLevel: 1, description: null, userCount: 0, users: [] },
    ],
  };

  async function setup(pkid: string | null): Promise<void> {
    service = jasmine.createSpyObj<AppUserService>('AppUserService', ['getByPkid', 'create', 'update']);
    service.getByPkid.and.returnValue(of(user));
    service.create.and.returnValue(of({ ...user, pkid: 3, userId: 'newbie', userName: 'New Bie' }));
    service.update.and.returnValue(of(user));

    lookupService = jasmine.createSpyObj<LookupService>('LookupService', ['getAppRoles']);
    lookupService.getAppRoles.and.returnValue(
      of([
        { pkid: 5, label: 'Administrator (Admin)' },
        { pkid: 6, label: 'User (User)' },
      ]),
    );

    await TestBed.configureTestingModule({
      imports: [AppUserForm],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: AppUserService, useValue: service },
        { provide: LookupService, useValue: lookupService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: (key: string) => (key === 'pkid' ? pkid : null) } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppUserForm);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  // ---------- Add ----------

  describe('add mode', () => {
    beforeEach(async () => await setup(null));

    it('loads the role lookup and starts with an enabled userId defaulted to active', () => {
      fixture.detectChanges();

      expect(lookupService.getAppRoles).toHaveBeenCalled();
      expect(service.getByPkid).not.toHaveBeenCalled();

      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeFalse();
      expect(component.form.getRawValue().isActive).toBeTrue();
      expect(component.form.controls['userId'].disabled).toBeFalse();
    });

    it('does not submit an invalid (empty) form', () => {
      fixture.detectChanges();
      (fixture.componentInstance as unknown as FormInternals).save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('creates the user with no password field and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({
        userId: 'newbie',
        userName: 'New Bie',
        isActive: true,
        rolePkids: [5, 6],
      });
      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        userId: 'newbie',
        userName: 'New Bie',
        isActive: true,
        rolePkids: [5, 6],
      });
      const sent = service.create.calls.mostRecent().args[0] as unknown as Record<string, unknown>;
      expect('password' in sent).toBeFalse();
      expect('passwordHash' in sent).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/app-users']);
    });

    it('shows a duplicate-account error when the API returns 409', () => {
      fixture.detectChanges();
      service.create.and.returnValue(throwError(() => ({ status: 409 })));
      const addSpy = spyOn(TestBed.inject(MessageService), 'add');

      const component = fixture.componentInstance as unknown as FormInternals;
      component.form.patchValue({ userId: 'helen', userName: 'Helen', isActive: true, rolePkids: [] });
      component.save();

      expect(addSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '帳號已存在。' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  // ---------- Edit ----------

  describe('edit mode', () => {
    beforeEach(async () => await setup('1'));

    it('loads the user, patches the form, and locks the immutable UserId', () => {
      fixture.detectChanges();

      expect(service.getByPkid).toHaveBeenCalledWith(1);

      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeTrue();

      const value = component.form.getRawValue();
      expect(value.userId).toBe('helen');
      expect(value.userName).toBe('Helen');
      expect(value.rolePkids).toEqual([5]);
      expect(component.form.controls['userId'].disabled).toBeTrue();
    });

    it('updates the user with the pkid in the body and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ userName: 'Helen (updated)', isActive: false });
      component.save();

      expect(service.update).toHaveBeenCalledWith({
        pkid: 1,
        userId: 'helen',
        userName: 'Helen (updated)',
        isActive: false,
        rolePkids: [5],
      });
      expect(router.navigate).toHaveBeenCalledWith(['/app-users']);
    });
  });
});
