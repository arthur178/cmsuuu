import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { MessageService } from 'primeng/api';

import { AppRole, AppRoleRequest } from '@core/models/app-role.model';
import { AppRoleService } from '@core/services/app-role.service';
import { LookupService } from '@core/services/lookup.service';
import { AppRoleForm } from './app-role-form';

interface FormInternals {
  form: {
    controls: Record<string, { disabled: boolean; setValue: (v: unknown) => void }>;
    patchValue: (v: Record<string, unknown>) => void;
    invalid: boolean;
  };
  save: () => void;
  isEdit: () => boolean;
}

describe('AppRoleForm', () => {
  let fixture: ComponentFixture<AppRoleForm>;
  let service: jasmine.SpyObj<AppRoleService>;
  let lookupService: jasmine.SpyObj<LookupService>;
  let router: Router;

  const role: AppRole = {
    pkid: 1,
    roleId: 'Admin',
    roleName: 'Administrator',
    permissionLevel: 1,
    description: '系統管理員',
    userCount: 1,
    users: [
      { pkid: 7, userId: 'helen', userName: 'helen', isActive: true, passwordUpdatedTime: null, roleCount: 0, roles: [] },
    ],
  };

  const createdRole: AppRole = { ...role, pkid: 3, roleId: 'Editor', roleName: 'Editor' };

  async function setup(pkid: string | null): Promise<void> {
    service = jasmine.createSpyObj<AppRoleService>('AppRoleService', [
      'getByPkid',
      'create',
      'update',
    ]);
    service.getByPkid.and.returnValue(of(role));
    service.create.and.returnValue(of(createdRole));
    service.update.and.returnValue(of(role));

    lookupService = jasmine.createSpyObj<LookupService>('LookupService', ['getAppUsers']);
    lookupService.getAppUsers.and.returnValue(
      of([
        { pkid: 7, label: 'helen (helen)' },
        { pkid: 8, label: 'Miles Sun (miles@uuu.com.tw)' },
      ]),
    );

    await TestBed.configureTestingModule({
      imports: [AppRoleForm],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: AppRoleService, useValue: service },
        { provide: LookupService, useValue: lookupService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: (key: string) => (key === 'pkid' ? pkid : null) } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppRoleForm);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  // ---------- Add ----------

  describe('add mode', () => {
    beforeEach(async () => await setup(null));

    it('loads the user lookup and starts with an empty form defaulted to level 100', () => {
      fixture.detectChanges();

      expect(lookupService.getAppUsers).toHaveBeenCalled();
      expect(service.getByPkid).not.toHaveBeenCalled();

      const component = fixture.componentInstance as unknown as FormInternals & {
        form: { getRawValue: () => AppRoleRequest };
      };
      expect(component.isEdit()).toBeFalse();
      expect(component.form.getRawValue().permissionLevel).toBe(100);
      expect(component.form.controls['roleId'].disabled).toBeFalse();
    });

    it('does not submit an invalid (empty) form', () => {
      fixture.detectChanges();
      (fixture.componentInstance as unknown as FormInternals).save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('creates the role and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({
        roleId: 'Editor',
        roleName: 'Editor',
        permissionLevel: 50,
        description: '編輯者',
        userPkids: [7, 8],
      });
      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        roleId: 'Editor',
        roleName: 'Editor',
        permissionLevel: 50,
        description: '編輯者',
        userPkids: [7, 8],
      });
      expect(router.navigate).toHaveBeenCalledWith(['/app-roles']);
    });

    it('shows a duplicate-code error when the API returns 409', () => {
      fixture.detectChanges();
      service.create.and.returnValue(throwError(() => ({ status: 409 })));
      const addSpy = spyOn(TestBed.inject(MessageService), 'add');

      const component = fixture.componentInstance as unknown as FormInternals;
      component.form.patchValue({
        roleId: 'Admin',
        roleName: 'Administrator',
        permissionLevel: 1,
        description: '系統管理員',
        userPkids: [],
      });
      component.save();

      expect(addSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '角色代碼已存在。' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  // ---------- Edit ----------

  describe('edit mode', () => {
    beforeEach(async () => await setup('1'));

    it('loads the role, patches the form, and locks the immutable RoleId', () => {
      fixture.detectChanges();

      expect(service.getByPkid).toHaveBeenCalledWith(1);

      const component = fixture.componentInstance as unknown as FormInternals & {
        form: { getRawValue: () => AppRoleRequest };
      };
      expect(component.isEdit()).toBeTrue();

      const value = component.form.getRawValue();
      expect(value.roleId).toBe('Admin');
      expect(value.roleName).toBe('Administrator');
      expect(value.permissionLevel).toBe(1);
      expect(value.userPkids).toEqual([7]);
      expect(component.form.controls['roleId'].disabled).toBeTrue();
    });

    it('updates the role with the pkid in the body and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ roleName: 'Administrator (updated)', permissionLevel: 2 });
      component.save();

      expect(service.update).toHaveBeenCalledWith({
        pkid: 1,
        roleId: 'Admin',
        roleName: 'Administrator (updated)',
        permissionLevel: 2,
        description: '系統管理員',
        userPkids: [7],
      });
      expect(router.navigate).toHaveBeenCalledWith(['/app-roles']);
    });
  });
});
