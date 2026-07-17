import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { Partner } from '@core/models/partner.model';
import { PartnerService } from '@core/services/partner.service';
import { PartnerDetail } from './partner-detail';

describe('PartnerDetail', () => {
  let fixture: ComponentFixture<PartnerDetail>;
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

  const unused: Partner = {
    ...microsoft,
    pkid: 2,
    name: 'Cisco',
    appKey: 'CSCO',
    imageFilename: null,
    courseCount: 0,
    certificationCount: 0,
    courseGroupCount: 0,
    promotionCount: 0,
    seminarCount: 0,
  };

  async function setup(pkid: string, partner: Partner = microsoft): Promise<void> {
    service = jasmine.createSpyObj<PartnerService>('PartnerService', ['getByPkid']);
    service.getByPkid.and.returnValue(of(partner));

    await TestBed.configureTestingModule({
      imports: [PartnerDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: PartnerService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['pkid', pkid]]) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PartnerDetail);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  it('loads the partner by pkid and renders its fields', async () => {
    await setup('1');
    fixture.detectChanges();

    expect(service.getByPkid).toHaveBeenCalledWith(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-name"]')?.textContent).toContain('Microsoft');
    expect(el.querySelector('[data-testid="view-appKey"]')?.textContent).toContain('MS');
    expect(el.querySelector('[data-testid="view-nameOnPartnerMenu"]')?.textContent).toContain(
      'Microsoft 課程',
    );
    expect(el.querySelector('[data-testid="view-displayOrder"]')?.textContent).toContain('1');
  });

  it('renders a dash when there is no image filename', async () => {
    await setup('2', unused);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-imageFilename"]')?.textContent).toContain('—');
  });

  it('shows all five usage counts and warns that an in-use partner cannot be deleted', async () => {
    await setup('1');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-courseCount"]')?.textContent).toContain('40');
    expect(el.querySelector('[data-testid="view-certificationCount"]')?.textContent).toContain('6');
    expect(el.querySelector('[data-testid="view-courseGroupCount"]')?.textContent).toContain('3');
    expect(el.querySelector('[data-testid="view-promotionCount"]')?.textContent).toContain('2');
    expect(el.querySelector('[data-testid="view-seminarCount"]')?.textContent).toContain('1');
    expect(el.querySelector('.hint-message')?.textContent).toContain('無法刪除');
  });

  it('omits the in-use warning when nothing references the partner', async () => {
    await setup('2', unused);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.hint-message')).toBeNull();
  });

  it('navigates to the edit page', async () => {
    await setup('1');
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { edit: () => void }).edit();

    expect(router.navigate).toHaveBeenCalledWith(['/partners', 1, 'edit']);
  });
});
