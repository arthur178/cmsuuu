import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';

import { PublishStatus } from '@core/models/publish-status.model';
import { PublishStatusService } from '@core/services/publish-status.service';
import { PublishStatusDetail } from './publish-status-detail';

describe('PublishStatusDetail', () => {
  let fixture: ComponentFixture<PublishStatusDetail>;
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

  async function setup(pkid: string): Promise<void> {
    service = jasmine.createSpyObj<PublishStatusService>('PublishStatusService', ['getByPkid']);
    service.getByPkid.and.returnValue(of(status));

    await TestBed.configureTestingModule({
      imports: [PublishStatusDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: PublishStatusService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['pkid', pkid]]) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PublishStatusDetail);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  }

  it('loads the status by pkid and renders its fields', async () => {
    await setup('2');
    fixture.detectChanges();

    expect(service.getByPkid).toHaveBeenCalledWith(2);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-pkid"]')?.textContent).toContain('2');
    expect(el.querySelector('[data-testid="view-description"]')?.textContent).toContain('已發布');
    expect(el.querySelector('[data-testid="view-isPublished"]')?.textContent).toContain('是');
    expect(el.querySelector('[data-testid="view-isDraft"]')?.textContent).toContain('否');
  });

  it('shows the usage counts that gate deletion', async () => {
    await setup('2');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="view-courseCount"]')?.textContent).toContain('12');
    expect(el.querySelector('[data-testid="view-promotionCount"]')?.textContent).toContain('3');
    expect(el.querySelector('.hint-message')?.textContent).toContain('無法刪除');
  });

  it('navigates to the edit page', async () => {
    await setup('2');
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { edit: () => void }).edit();

    expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses', 2, 'edit']);
  });
});
