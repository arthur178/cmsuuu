import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { Partner, PartnerRequest } from '@core/models/partner.model';
import { PartnerService } from '@core/services/partner.service';
import { PartnerForm } from './partner-form';

interface FormInternals {
  form: {
    patchValue: (v: Record<string, unknown>) => void;
    getRawValue: () => PartnerRequest & { imageFilename: string };
    invalid: boolean;
  };
  save: () => void;
  isEdit: () => boolean;
}

describe('PartnerForm', () => {
  let fixture: ComponentFixture<PartnerForm>;
  let service: jasmine.SpyObj<PartnerService>;
  let router: Router;

  const microsoft: Partner = {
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
  };

  async function setup(pkid: string | null): Promise<void> {
    service = jasmine.createSpyObj<PartnerService>('PartnerService', [
      'getByPkid',
      'create',
      'update',
    ]);
    service.getByPkid.and.returnValue(of(microsoft));
    service.create.and.returnValue(of({ ...microsoft, pkid: 7, name: 'Red Hat' }));
    service.update.and.returnValue(of(microsoft));

    await TestBed.configureTestingModule({
      imports: [PartnerForm],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: PartnerService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: (key: string) => (key === 'pkid' ? pkid : null) } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PartnerForm);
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
      expect(component.form.getRawValue().displayOrder).toBe(0);
    });

    it('does not submit an invalid (empty) form', () => {
      fixture.detectChanges();
      (fixture.componentInstance as unknown as FormInternals).save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('requires every NOT NULL field — a missing appKey blocks submit', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({
        name: 'Red Hat',
        nameOnPartnerMenu: 'Red Hat 課程',
        nameOnCourseDetailPage: 'Red Hat',
        displayOrder: 5,
      });
      component.save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('creates the partner and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({
        name: 'Red Hat',
        appKey: 'RH',
        nameOnPartnerMenu: 'Red Hat 課程',
        nameOnCourseDetailPage: 'Red Hat',
        displayOrder: 5,
        imageFilename: 'redhat.png',
      });
      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        name: 'Red Hat',
        appKey: 'RH',
        nameOnPartnerMenu: 'Red Hat 課程',
        nameOnCourseDetailPage: 'Red Hat',
        displayOrder: 5,
        imageFilename: 'redhat.png',
      });
      expect(router.navigate).toHaveBeenCalledWith(['/partners']);
    });

    it('sends null — not an empty string — when the optional image filename is blank', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({
        name: 'Red Hat',
        appKey: 'RH',
        nameOnPartnerMenu: 'Red Hat 課程',
        nameOnCourseDetailPage: 'Red Hat',
        displayOrder: 5,
        imageFilename: '',
      });
      component.save();

      expect(service.create).toHaveBeenCalledWith(
        jasmine.objectContaining({ imageFilename: null }),
      );
    });
  });

  // ---------- Edit ----------

  describe('edit mode', () => {
    beforeEach(async () => await setup('1'));

    it('loads the partner and patches every field', () => {
      fixture.detectChanges();

      expect(service.getByPkid).toHaveBeenCalledWith(1);

      const component = fixture.componentInstance as unknown as FormInternals;
      expect(component.isEdit()).toBeTrue();

      const value = component.form.getRawValue();
      expect(value.name).toBe('Microsoft');
      expect(value.appKey).toBe('MS');
      expect(value.nameOnPartnerMenu).toBe('Microsoft 課程');
      expect(value.displayOrder).toBe(1);
      expect(value.imageFilename).toBe('ms.png');
    });

    it('updates the partner with the pkid in the body and returns to the list', () => {
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as FormInternals;

      component.form.patchValue({ name: 'Microsoft (updated)', displayOrder: 3 });
      component.save();

      expect(service.update).toHaveBeenCalledWith({
        pkid: 1,
        name: 'Microsoft (updated)',
        appKey: 'MS',
        nameOnPartnerMenu: 'Microsoft 課程',
        nameOnCourseDetailPage: 'Microsoft',
        displayOrder: 3,
        imageFilename: 'ms.png',
      });
      expect(router.navigate).toHaveBeenCalledWith(['/partners']);
    });
  });
});
