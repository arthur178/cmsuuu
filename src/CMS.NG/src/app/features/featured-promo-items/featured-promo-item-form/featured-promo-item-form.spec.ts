import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import {
  FeaturedPromoItemRequest,
  PromotionLookup,
} from '@core/models/featured-promo-item.model';
import { FeaturedPromoItemForm } from './featured-promo-item-form';

const PROMOTIONS: PromotionLookup[] = [
  { pkid: 10, promoCode: '20251215_n8n', topic: 'n8n自動化三部曲', description: '從自動化新手到企業級AI架構師學習路徑' },
  { pkid: 11, promoCode: '251211_GoogleAI', topic: 'Google AI工具一次掌握', description: '不需技術基礎！' },
];

function blankSeed(): FeaturedPromoItemRequest {
  return {
    pkid: 0,
    scheduleOn: '2026-03-26',
    trainingCenterPkid: 1,
    slot: 1,
    promotionPkid: 0,
    topic: '',
    description: '',
  };
}

function editSeed(): FeaturedPromoItemRequest {
  return {
    pkid: 5,
    scheduleOn: '2026-03-16',
    trainingCenterPkid: 1,
    slot: 2,
    promotionPkid: 10,
    topic: '既有主題',
    description: '既有描述',
  };
}

describe('FeaturedPromoItemForm', () => {
  let fixture: ComponentFixture<FeaturedPromoItemForm>;

  async function setup(seed: FeaturedPromoItemRequest): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [FeaturedPromoItemForm],
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(FeaturedPromoItemForm);
    fixture.componentRef.setInput('promotions', PROMOTIONS);
    fixture.componentRef.setInput('seed', seed);
    fixture.detectChanges();
  }

  type FormHost = {
    form: import('@angular/forms').FormGroup;
    submit: () => void;
    save: { subscribe: (fn: (r: FeaturedPromoItemRequest) => void) => void };
    cancel: { subscribe: (fn: () => void) => void };
  };
  const host = (): FormHost => fixture.componentInstance as unknown as FormHost;

  // ---------- New (empty) ----------

  it('starts empty and invalid in New mode', async () => {
    await setup(blankSeed());

    expect(host().form.get('topic')!.value).toBe('');
    expect(host().form.get('description')!.value).toBe('');
    expect(host().form.get('promotionPkid')!.value).toBe(0);
    expect(host().form.valid).toBeFalse();
  });

  it('disables Save while required fields are missing', async () => {
    await setup(blankSeed());
    const saveBtn = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="save-btn"]',
    ) as HTMLButtonElement;

    expect(saveBtn.disabled).toBeTrue();

    host().form.patchValue({ promotionPkid: 10, topic: 'x', description: 'y' });
    fixture.detectChanges();
    expect(saveBtn.disabled).toBeFalse();
  });

  // ---------- Edit (populated) ----------

  it('shows the existing values in Edit mode and does NOT overwrite them on init', async () => {
    await setup(editSeed());

    // Even though promo 10 has its own topic/description, the seeded (edited) values survive.
    expect(host().form.get('promotionPkid')!.value).toBe(10);
    expect(host().form.get('topic')!.value).toBe('既有主題');
    expect(host().form.get('description')!.value).toBe('既有描述');
    expect(host().form.valid).toBeTrue();
  });

  // ---------- PromoCode lookup ----------

  it('pre-fills Topic/Description from the promotion when the user picks a PromoCode', async () => {
    await setup(blankSeed());

    host().form.get('promotionPkid')!.setValue(11);

    expect(host().form.get('topic')!.value).toBe('Google AI工具一次掌握');
    expect(host().form.get('description')!.value).toBe('不需技術基礎！');
  });

  // ---------- Submit ----------

  it('emits the merged request (seed pass-through + trimmed fields) on submit', async () => {
    await setup(blankSeed());
    let emitted: FeaturedPromoItemRequest | undefined;
    host().save.subscribe((r) => (emitted = r));

    host().form.patchValue({ promotionPkid: 10, topic: '  主題  ', description: '  描述  ' });
    host().submit();

    expect(emitted).toEqual({
      pkid: 0,
      scheduleOn: '2026-03-26',
      trainingCenterPkid: 1,
      slot: 1,
      promotionPkid: 10,
      topic: '主題',
      description: '描述',
    });
  });

  it('does not emit save when the form is invalid', async () => {
    await setup(blankSeed());
    let emitted = false;
    host().save.subscribe(() => (emitted = true));

    host().submit();

    expect(emitted).toBeFalse();
  });

  it('emits cancel when Cancel is clicked', async () => {
    await setup(blankSeed());
    let cancelled = false;
    host().cancel.subscribe(() => (cancelled = true));

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="cancel-btn"]')!
      .click();

    expect(cancelled).toBeTrue();
  });
});
