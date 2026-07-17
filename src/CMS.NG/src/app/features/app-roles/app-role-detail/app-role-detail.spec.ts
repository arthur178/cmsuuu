import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { AppRole } from '@core/models/app-role.model';
import { AppRoleService } from '@core/services/app-role.service';
import { AppRoleDetail } from './app-role-detail';

describe('AppRoleDetail', () => {
  let fixture: ComponentFixture<AppRoleDetail>;
  let service: jasmine.SpyObj<AppRoleService>;
  let router: Router;

  const role: AppRole = {
    pkid: 1,
    roleId: 'Admin',
    roleName: 'Administrator',
    permissionLevel: 1,
    description: '系統管理員',
    userCount: 2,
    users: [
      { pkid: 7, userId: 'helen', userName: 'helen', isActive: true, passwordUpdatedTime: null, roleCount: 0, roles: [] },
      {
        pkid: 8,
        userId: 'miles@uuu.com.tw',
        userName: 'Miles Sun',
        isActive: false,
        passwordUpdatedTime: null,
        roleCount: 0,
        roles: [],
      },
    ],
  };

  async function setup(pkid: string): Promise<void> {
    service = jasmine.createSpyObj<AppRoleService>('AppRoleService', ['getByPkid']);
    service.getByPkid.and.returnValue(of(role));

    await TestBed.configureTestingModule({
      imports: [AppRoleDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: AppRoleService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['pkid', pkid]]) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppRoleDetail);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  it('loads the role by pkid and renders its fields', async () => {
    await setup('1');
    fixture.detectChanges();

    expect(service.getByPkid).toHaveBeenCalledWith(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-roleId"]')?.textContent).toContain('Admin');
    expect(el.querySelector('[data-testid="view-roleName"]')?.textContent).toContain(
      'Administrator',
    );
    expect(el.querySelector('[data-testid="view-permissionLevel"]')?.textContent).toContain('1');
    expect(el.querySelector('[data-testid="view-description"]')?.textContent).toContain(
      '系統管理員',
    );
  });

  it('lists the users assigned to the role', async () => {
    await setup('1');
    fixture.detectChanges();

    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('.user-list__item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('helen (helen)');
    expect(items[1].textContent).toContain('Miles Sun (miles@uuu.com.tw)');
  });

  it('navigates to the edit page', async () => {
    await setup('1');
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { edit: () => void }).edit();

    expect(router.navigate).toHaveBeenCalledWith(['/app-roles', 1, 'edit']);
  });
});
