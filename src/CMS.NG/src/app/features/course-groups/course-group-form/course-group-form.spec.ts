import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { CourseGroup, CourseGroupRequest } from '@core/models/course-group.model';
import { CourseGroupService } from '@core/services/course-group.service';
import { CourseGroupForm } from './course-group-form';

interface FormInternals {
  form: {
    patchValue: (v: Record<string, unknown>) => void;
    getRawValue: () => CourseGroupRequest;
    invalid: boolean;
  };
  save: () => void;
  isEdit: () => boolean;
}

describe('CourseGroupForm', () => {
  let fixture: ComponentFixture<CourseGroupForm>;
  let service: jasmine.SpyObj<CourseGroupService>;
  let router: Router;

  const cloud: CourseGroup = {
    pkid: 1,
    description: '雲端運算',
    courseCount: 12,
    partnerCourseGroupCount: 2,
  };

  async function setup(pkid: string | null): Promise<void> {
    service = jasmine.createSpyObj<CourseGroupService>('CourseGroupService', [
      'getByPkid',
      'create',
      'update',
    ]);
    service.getByPkid.and.returnValue(of(cloud));
    service.create.and.returnValue(of({ ...cloud, pkid: 9, description: '人工智慧' }));
    service.update.and.returnValue(of(cloud));

    await TestBed.configureTestingModule({
      imports: [CourseGroupForm],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: CourseGroupService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: (key: string) => (key === 'pkid' ? pkid : null) } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseGroupForm);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  // ---------- Add ----------

  describe('add mode', () => {
    beforeEach(async () => await setup(null));

    it('starts with an empty form and does not load a record', () => {
      fixture.detectChanges();

      expect(service.getByPkid).not.toHaveBeenCalled();
      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeFalse();
      expect(component.form.getRawValue().description).toBe('');
    });

    it('does not submit an empty description', () => {
      fixture.detectChanges();
      (fixture.componentInstance as unknown as FormInternals).save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('creates the group and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ description: '人工智慧' });
      component.save();

      expect(service.create).toHaveBeenCalledWith({ pkid: 0, description: '人工智慧' });
      expect(router.navigate).toHaveBeenCalledWith(['/course-groups']);
    });

    it('trims the description before sending it', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ description: '  人工智慧  ' });
      component.save();

      expect(service.create).toHaveBeenCalledWith({ pkid: 0, description: '人工智慧' });
    });
  });

  // ---------- Edit ----------

  describe('edit mode', () => {
    beforeEach(async () => await setup('1'));

    it('loads the group and patches the description', () => {
      fixture.detectChanges();

      expect(service.getByPkid).toHaveBeenCalledWith(1);

      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeTrue();
      expect(component.form.getRawValue().description).toBe('雲端運算');
    });

    it('updates the group with the pkid in the body and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ description: '雲端運算（更新）' });
      component.save();

      expect(service.update).toHaveBeenCalledWith({ pkid: 1, description: '雲端運算（更新）' });
      expect(router.navigate).toHaveBeenCalledWith(['/course-groups']);
    });
  });
});
