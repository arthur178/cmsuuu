import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import {
  FeaturedPromoItem,
  FeaturedPromoItemRequest,
} from '@core/models/featured-promo-item.model';
import { FeaturedPromoItemService } from '@core/services/featured-promo-item.service';
import { LookupService } from '@core/services/lookup.service';
import { FeaturedPromoItemList } from './featured-promo-item-list';

function item(overrides: Partial<FeaturedPromoItem> = {}): FeaturedPromoItem {
  return {
    pkid: 1,
    scheduleOn: '2026-03-16',
    trainingCenterPkid: 1,
    slot: 1,
    promotionPkid: 10,
    topic: 'n8n自動化三部曲',
    description: '從自動化新手到企業級AI架構師學習路徑',
    promotion: { pkid: 10, promoCode: '20251215_n8n' },
    trainingCenter: { pkid: 1, name: '台北' },
    ...overrides,
  };
}

interface ListHost {
  activeCenter: () => number | null;
  weekStart: () => Date;
  weekLabel: () => string;
  clipboard: () => unknown;
  editSeed: FeaturedPromoItemRequest | null;
  editingKey: () => string | null;
  selectCenter: (pkid: number) => void;
  prevWeek: () => void;
  nextWeek: () => void;
  copy: (i: FeaturedPromoItem) => void;
  startPaste: (iso: string, slot: number) => void;
  onSave: (r: FeaturedPromoItemRequest) => void;
  confirmDelete: (i: FeaturedPromoItem) => void;
  move: (i: FeaturedPromoItem, d: 'up' | 'down') => void;
}

describe('FeaturedPromoItemList', () => {
  let fixture: ComponentFixture<FeaturedPromoItemList>;
  let service: jasmine.SpyObj<FeaturedPromoItemService>;
  let lookupService: jasmine.SpyObj<LookupService>;
  let confirmationService: ConfirmationService;

  const filled = item({ pkid: 1, scheduleOn: '2026-03-16', slot: 1 });

  async function setup(): Promise<void> {
    service = jasmine.createSpyObj<FeaturedPromoItemService>('FeaturedPromoItemService', [
      'query',
      'create',
      'update',
      'delete',
      'move',
    ]);
    service.query.and.returnValue(of([filled]));
    service.create.and.returnValue(of(filled));
    service.update.and.returnValue(of(filled));
    service.delete.and.returnValue(of(void 0));
    service.move.and.returnValue(of(void 0));

    lookupService = jasmine.createSpyObj<LookupService>('LookupService', [
      'getTrainingCenters',
      'getPromotions',
    ]);
    lookupService.getTrainingCenters.and.returnValue(
      of([
        { pkid: 1, label: '台北' },
        { pkid: 2, label: '新竹' },
      ]),
    );
    lookupService.getPromotions.and.returnValue(
      of([{ pkid: 10, promoCode: '20251215_n8n', topic: 'n8n自動化三部曲', description: '從自動化新手到企業級AI架構師學習路徑' }]),
    );

    await TestBed.configureTestingModule({
      imports: [FeaturedPromoItemList],
      providers: [
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
        { provide: FeaturedPromoItemService, useValue: service },
        { provide: LookupService, useValue: lookupService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FeaturedPromoItemList);
    confirmationService = TestBed.inject(ConfirmationService);
  }

  // Seed a known week (Monday 2026-03-16) so week/query assertions are deterministic.
  beforeEach(() =>
    sessionStorage.setItem(
      'featured-promo-item-list-filters',
      JSON.stringify({ trainingCenterPkid: 1, weekStart: '2026-03-16' }),
    ),
  );
  afterEach(() => sessionStorage.clear());

  const host = (): ListHost => fixture.componentInstance as unknown as ListHost;

  it('loads the lookups, then queries the active centre for the current week', async () => {
    await setup();
    fixture.detectChanges();

    expect(lookupService.getTrainingCenters).toHaveBeenCalled();
    expect(lookupService.getPromotions).toHaveBeenCalled();
    expect(service.query).toHaveBeenCalledTimes(1);
    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ trainingCenterPkid: 1, weekStart: '2026-03-16' }),
    );
  });

  it('renders a tab per training centre and a 7-day grid', async () => {
    await setup();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('[role="tab"]').length).toBe(2);
    expect(el.querySelectorAll('.day').length).toBe(7);
    // Monday header shows 3/16 (一).
    expect(el.querySelector('[data-testid="day-2026-03-16"]')!.textContent).toContain('3/16 (一)');
  });

  it('renders the filled slot with its PromoCode, Topic and Description', async () => {
    await setup();
    fixture.detectChanges();

    const cell = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="slot-2026-03-16-1"]',
    )!;
    expect(cell.textContent).toContain('20251215_n8n');
    expect(cell.textContent).toContain('n8n自動化三部曲');
    expect(cell.textContent).toContain('從自動化新手到企業級AI架構師學習路徑');
  });

  it('shows the week label Monday..Sunday', async () => {
    await setup();
    fixture.detectChanges();

    expect(host().weekLabel()).toBe('3/16 -- 3/22');
  });

  it('re-queries with the new centre when a tab is clicked', async () => {
    await setup();
    fixture.detectChanges();

    host().selectCenter(2);

    expect(host().activeCenter()).toBe(2);
    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ trainingCenterPkid: 2, weekStart: '2026-03-16' }),
    );
  });

  it('advances one week and re-queries (one-week ScheduleOn filter)', async () => {
    await setup();
    fixture.detectChanges();

    host().nextWeek();

    expect(host().weekLabel()).toBe('3/23 -- 3/29');
    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ trainingCenterPkid: 1, weekStart: '2026-03-23' }),
    );
  });

  it('goes back one week and re-queries', async () => {
    await setup();
    fixture.detectChanges();

    host().prevWeek();

    expect(service.query).toHaveBeenCalledWith(
      jasmine.objectContaining({ weekStart: '2026-03-09' }),
    );
  });

  it('Copy stores the row; Paste seeds a new form from it', async () => {
    await setup();
    fixture.detectChanges();

    host().copy(filled);
    expect(host().clipboard()).toEqual({
      promotionPkid: 10,
      topic: 'n8n自動化三部曲',
      description: '從自動化新手到企業級AI架構師學習路徑',
    });

    // Paste onto an empty slot (3/17 slot 2).
    host().startPaste('2026-03-17', 2);
    expect(host().editSeed).toEqual({
      pkid: 0,
      scheduleOn: '2026-03-17',
      trainingCenterPkid: 1,
      slot: 2,
      promotionPkid: 10,
      topic: 'n8n自動化三部曲',
      description: '從自動化新手到企業級AI架構師學習路徑',
    });
    expect(host().editingKey()).toBe('new:2026-03-17:2');
  });

  it('onSave with pkid 0 calls create; with a pkid calls update', async () => {
    await setup();
    fixture.detectChanges();

    host().onSave({
      pkid: 0,
      scheduleOn: '2026-03-16',
      trainingCenterPkid: 1,
      slot: 2,
      promotionPkid: 10,
      topic: 't',
      description: 'd',
    });
    expect(service.create).toHaveBeenCalledTimes(1);

    host().onSave({ ...filled, pkid: 1 } as FeaturedPromoItemRequest);
    expect(service.update).toHaveBeenCalledTimes(1);
  });

  it('surfaces the 409 when the slot is already taken', async () => {
    await setup();
    fixture.detectChanges();
    service.create.and.returnValue(throwError(() => ({ status: 409 })));
    const addSpy = spyOn(TestBed.inject(MessageService), 'add');

    host().onSave({
      pkid: 0,
      scheduleOn: '2026-03-16',
      trainingCenterPkid: 1,
      slot: 2,
      promotionPkid: 10,
      topic: 't',
      description: 'd',
    });

    expect(addSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({ severity: 'error', detail: '此日期／位置已有上稿資料。' }),
    );
  });

  it('deletes after confirmation, then refreshes', fakeAsync(async () => {
    await setup();
    fixture.detectChanges();
    spyOn(confirmationService, 'confirm').and.callFake((options) => {
      options.accept?.();
      return confirmationService;
    });

    host().confirmDelete(filled);
    tick();

    expect(service.delete).toHaveBeenCalledWith(1);
    expect(service.query).toHaveBeenCalledTimes(2);
  }));

  it('moves a row down, then refreshes', async () => {
    await setup();
    fixture.detectChanges();

    host().move(filled, 'down');

    expect(service.move).toHaveBeenCalledWith(1, 'down');
    expect(service.query).toHaveBeenCalledTimes(2);
  });
});
