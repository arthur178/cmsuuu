import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { MessageService } from 'primeng/api';

import { PublishStatus, PublishStatusRequest } from '@core/models/publish-status.model';
import { PublishStatusService } from '@core/services/publish-status.service';
import { PublishStatusForm } from './publish-status-form';

interface FormInternals {
  form: {
    controls: Record<string, { disabled: boolean }>;
    patchValue: (v: Record<string, unknown>) => void;
    getRawValue: () => PublishStatusRequest;
    invalid: boolean;
  };
  save: () => void;
  isEdit: () => boolean;
}

describe('PublishStatusForm', () => {
  let fixture: ComponentFixture<PublishStatusForm>;
  let service: jasmine.SpyObj<PublishStatusService>;
  let router: Router;

  const status: PublishStatus = {
    pkid: 2,
    description: '已發布',
    isDraft: false,
    isPublished: true,
    isDiscontinued: false,
    courseCount: 12,
    promotionCount: 3,
  };

  const created: PublishStatus = {
    ...status,
    pkid: 9,
    description: '已下架',
    isPublished: false,
    isDiscontinued: true,
    courseCount: 0,
    promotionCount: 0,
  };

  async function setup(pkid: string | null): Promise<void> {
    service = jasmine.createSpyObj<PublishStatusService>('PublishStatusService', [
      'getByPkid',
      'create',
      'update',
    ]);
    service.getByPkid.and.returnValue(of(status));
    service.create.and.returnValue(of(created));
    service.update.and.returnValue(of(status));

    await TestBed.configureTestingModule({
      imports: [PublishStatusForm],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: PublishStatusService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: (key: string) => (key === 'pkid' ? pkid : null) } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PublishStatusForm);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  // ---------- Add ----------

  describe('add mode', () => {
    beforeEach(async () => await setup(null));

    it('starts with an empty form and an editable pkid (this table has no IDENTITY column)', () => {
      fixture.detectChanges();

      expect(service.getByPkid).not.toHaveBeenCalled();

      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeFalse();
      expect(component.form.controls['pkid'].disabled).toBeFalse();
      expect(component.form.getRawValue().pkid).toBeNull();
    });

    it('does not submit without a pkid, even when the rest of the form is filled in', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ description: '已下架', isDiscontinued: true });
      component.save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('does not submit without a description', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ pkid: 9 });
      component.save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('creates the status and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({
        pkid: 9,
        description: '已下架',
        isDraft: false,
        isPublished: false,
        isDiscontinued: true,
      });
      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 9,
        description: '已下架',
        isDraft: false,
        isPublished: false,
        isDiscontinued: true,
      });
      expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses']);
    });

    it('shows a duplicate-pkid error when the API returns 409', () => {
      fixture.detectChanges();
      service.create.and.returnValue(throwError(() => ({ status: 409 })));
      const addSpy = spyOn(TestBed.inject(MessageService), 'add');

      const component = fixture.componentInstance as unknown as FormInternals;
      component.form.patchValue({ pkid: 1, description: '草稿', isDraft: true });
      component.save();

      expect(addSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '主代碼已存在。' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  // ---------- Edit ----------

  describe('edit mode', () => {
    beforeEach(async () => await setup('2'));

    it('loads the status, patches the form, and locks the immutable pkid', () => {
      fixture.detectChanges();

      expect(service.getByPkid).toHaveBeenCalledWith(2);

      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeTrue();

      const value = component.form.getRawValue();
      expect(value.pkid).toBe(2);
      expect(value.description).toBe('已發布');
      expect(value.isPublished).toBeTrue();
      expect(component.form.controls['pkid'].disabled).toBeTrue();
    });

    it('updates the status with the pkid in the body and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ description: '已發布（更新）' });
      component.save();

      expect(service.update).toHaveBeenCalledWith({
        pkid: 2,
        description: '已發布（更新）',
        isDraft: false,
        isPublished: true,
        isDiscontinued: false,
      });
      expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses']);
    });
  });
});
