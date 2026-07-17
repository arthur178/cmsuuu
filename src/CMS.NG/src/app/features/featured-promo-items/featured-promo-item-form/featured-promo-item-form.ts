import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';

import {
  FeaturedPromoItemRequest,
  PromotionLookup,
} from '@core/models/featured-promo-item.model';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

/**
 * Inline Edit / New / Paste form for a single grid slot. The host passes a fully-formed request
 * `seed` (it owns scheduleOn / trainingCenterPkid / slot); this component only edits the three
 * user-facing fields — the PromoCode (→ Promotion_pkid), Topic and Description.
 */
@Component({
  selector: 'app-featured-promo-item-form',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, SelectModule, RowAuditBadge],
  templateUrl: './featured-promo-item-form.html',
  styleUrl: './featured-promo-item-form.scss',
})
export class FeaturedPromoItemForm implements OnInit {
  /** Options for the PromoCode picker. */
  @Input({ required: true }) promotions: PromotionLookup[] = [];

  /** The row being edited (edit) or a blank/pasted template (new). Non-editable fields pass through. */
  @Input({ required: true }) seed!: FeaturedPromoItemRequest;

  @Output() readonly save = new EventEmitter<FeaturedPromoItemRequest>();
  @Output() readonly cancel = new EventEmitter<void>();

  private readonly fb = inject(FormBuilder);

  protected readonly form = this.fb.nonNullable.group({
    promotionPkid: [0, [Validators.required, Validators.min(1)]],
    topic: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [Validators.required, Validators.maxLength(300)]],
  });

  ngOnInit(): void {
    this.form.patchValue({
      promotionPkid: this.seed.promotionPkid || 0,
      topic: this.seed.topic ?? '',
      description: this.seed.description ?? '',
    });

    // Subscribe AFTER the initial patch so restoring an existing row keeps its own Topic/Description.
    // A later user pick of a PromoCode pre-fills those from the chosen promotion.
    this.form.controls.promotionPkid.valueChanges.subscribe((pkid) => {
      const promo = this.promotions.find((p) => p.pkid === pkid);
      if (promo) {
        this.form.patchValue({ topic: promo.topic, description: promo.description }, { emitEvent: false });
      }
    });
  }

  /** `{ pkid, label }` shape for p-select — label is the PromoCode. */
  protected get promoOptions(): { pkid: number; label: string }[] {
    return this.promotions.map((p) => ({ pkid: p.pkid, label: p.promoCode }));
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.save.emit({
      ...this.seed,
      promotionPkid: value.promotionPkid,
      topic: value.topic.trim(),
      description: value.description.trim(),
    });
  }
}
