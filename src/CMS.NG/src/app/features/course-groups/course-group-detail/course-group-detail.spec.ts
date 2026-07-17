import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { CourseGroup } from '@core/models/course-group.model';
import { CourseGroupService } from '@core/services/course-group.service';
import { CourseGroupDetail } from './course-group-detail';

describe('CourseGroupDetail', () => {
  let fixture: ComponentFixture<CourseGroupDetail>;
  let service: jasmine.SpyObj<CourseGroupService>;
  let router: Router;

  const inUse: CourseGroup = {
    pkid: 1,
    description: '雲端運算',
    courseCount: 12,
    partnerCourseGroupCount: 2,
  };

  const empty: CourseGroup = {
    pkid: 2,
    description: '尚未使用的群組',
    courseCount: 0,
    partnerCourseGroupCount: 0,
  };

  async function setup(pkid: string, group: CourseGroup = inUse): Promise<void> {
    service = jasmine.createSpyObj<CourseGroupService>('CourseGroupService', ['getByPkid']);
    service.getByPkid.and.returnValue(of(group));

    await TestBed.configureTestingModule({
      imports: [CourseGroupDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: CourseGroupService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['pkid', pkid]]) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseGroupDetail);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  it('loads the group by pkid and renders its fields', async () => {
    await setup('1');
    fixture.detectChanges();

    expect(service.getByPkid).toHaveBeenCalledWith(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-pkid"]')?.textContent).toContain('1');
    expect(el.querySelector('[data-testid="view-description"]')?.textContent).toContain('雲端運算');
  });

  it('shows the usage counts and warns that an in-use group cannot be deleted', async () => {
    await setup('1');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-courseCount"]')?.textContent).toContain('12');
    expect(el.querySelector('[data-testid="view-partnerCourseGroupCount"]')?.textContent).toContain(
      '2',
    );
    expect(el.querySelector('.hint-message')?.textContent).toContain('無法刪除');
  });

  it('omits the in-use warning for an empty group', async () => {
    await setup('2', empty);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.hint-message')).toBeNull();
  });

  it('navigates to the edit page', async () => {
    await setup('1');
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { edit: () => void }).edit();

    expect(router.navigate).toHaveBeenCalledWith(['/course-groups', 1, 'edit']);
  });
});
