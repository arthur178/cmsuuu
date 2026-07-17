import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { ConfirmationService, MessageService } from 'primeng/api';

import {
  FeaturedPromoItem,
  FeaturedPromoItemRequest,
  PromotionLookup,
} from '@core/models/featured-promo-item.model';
import { LookupItem } from '@core/models/lookup-item.model';
import { FeaturedPromoItemService } from '@core/services/featured-promo-item.service';
import { LookupService } from '@core/services/lookup.service';
import { addDays, mondayOf, toIso } from '@core/utils/date.util';
import { FeaturedPromoItemForm } from '../featured-promo-item-form/featured-promo-item-form';

const FILTERS_KEY = 'featured-promo-item-list-filters';

/** One weekday cell header in the grid. */
interface WeekDay {
  iso: string;
  /** `M/d`. */
  label: string;
  /** Chinese weekday: 一..日. */
  weekday: string;
}

/** In-memory clipboard for Copy → Paste. */
interface Clipboard {
  promotionPkid: number;
  topic: string;
  description: string;
}

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

@Component({
  selector: 'app-featured-promo-item-list',
  imports: [ButtonModule, FeaturedPromoItemForm],
  templateUrl: './featured-promo-item-list.html',
  styleUrl: './featured-promo-item-list.scss',
})
export class FeaturedPromoItemList implements OnInit {
  private readonly service = inject(FeaturedPromoItemService);
  private readonly lookupService = inject(LookupService);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly trainingCenters = signal<LookupItem[]>([]);
  protected readonly promotions = signal<PromotionLookup[]>([]);
  protected readonly items = signal<FeaturedPromoItem[]>([]);
  protected readonly loading = signal(false);

  protected readonly activeCenter = signal<number | null>(null);
  /** Monday of the selected week (local midnight). */
  protected readonly weekStart = signal<Date>(mondayOf(new Date()));

  /** Identifies the cell in edit mode: `edit:{pkid}` or `new:{iso}:{slot}`. Null when nothing is open. */
  protected readonly editingKey = signal<string | null>(null);
  protected editSeed: FeaturedPromoItemRequest | null = null;

  protected readonly clipboard = signal<Clipboard | null>(null);

  protected readonly slots = [1, 2, 3];

  /** The seven Monday..Sunday day headers for the current week. */
  protected readonly weekDays = computed<WeekDay[]>(() => {
    const monday = this.weekStart();
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      return {
        iso: toIso(date)!,
        label: `${date.getMonth() + 1}/${date.getDate()}`,
        weekday: WEEKDAY_LABELS[date.getDay()],
      };
    });
  });

  /** `M/d -- M/d` label for the week navigator. */
  protected readonly weekLabel = computed(() => {
    const start = this.weekStart();
    const end = addDays(start, 6);
    return `${start.getMonth() + 1}/${start.getDate()} -- ${end.getMonth() + 1}/${end.getDate()}`;
  });

  ngOnInit(): void {
    this.restoreState();

    this.loading.set(true);
    forkJoin({
      centers: this.lookupService.getTrainingCenters(),
      promotions: this.lookupService.getPromotions(),
    }).subscribe({
      next: ({ centers, promotions }) => {
        this.trainingCenters.set(centers);
        this.promotions.set(promotions);
        // Default to the first tab when nothing was restored.
        if (this.activeCenter() === null && centers.length > 0) {
          this.activeCenter.set(centers[0].pkid);
        }
        this.search();
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入選項失敗。' });
      },
    });
  }

  // ---------- Session state ----------

  private restoreState(): void {
    const saved = sessionStorage.getItem(FILTERS_KEY);
    if (!saved) return;

    const parsed = JSON.parse(saved) as { trainingCenterPkid?: number; weekStart?: string };
    if (typeof parsed.trainingCenterPkid === 'number') this.activeCenter.set(parsed.trainingCenterPkid);
    if (parsed.weekStart) {
      const [y, m, d] = parsed.weekStart.split('-').map(Number);
      if (y && m && d) this.weekStart.set(mondayOf(new Date(y, m - 1, d)));
    }
  }

  private saveState(): void {
    sessionStorage.setItem(
      FILTERS_KEY,
      JSON.stringify({ trainingCenterPkid: this.activeCenter(), weekStart: toIso(this.weekStart()) }),
    );
  }

  // ---------- Data ----------

  protected search(): void {
    this.loading.set(true);
    this.editingKey.set(null);
    this.saveState();

    this.service
      .query({ trainingCenterPkid: this.activeCenter(), weekStart: toIso(this.weekStart()) })
      .subscribe({
        next: (items) => {
          this.items.set(items);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.messageService.add({ severity: 'error', summary: '錯誤', detail: '查詢上稿資料失敗。' });
        },
      });
  }

  /** The row at (day, slot) for the active centre, if any. */
  protected cellItem(iso: string, slot: number): FeaturedPromoItem | undefined {
    return this.items().find((i) => i.scheduleOn === iso && i.slot === slot);
  }

  // ---------- Tabs & week navigation ----------

  protected selectCenter(pkid: number): void {
    if (this.activeCenter() === pkid) return;
    this.activeCenter.set(pkid);
    this.search();
  }

  protected prevWeek(): void {
    this.weekStart.set(addDays(this.weekStart(), -7));
    this.search();
  }

  protected nextWeek(): void {
    this.weekStart.set(addDays(this.weekStart(), 7));
    this.search();
  }

  // ---------- Edit state ----------

  protected isEditingItem(item: FeaturedPromoItem | undefined): boolean {
    return !!item && this.editingKey() === `edit:${item.pkid}`;
  }

  protected isEditingNew(iso: string, slot: number): boolean {
    return this.editingKey() === `new:${iso}:${slot}`;
  }

  protected startEdit(item: FeaturedPromoItem): void {
    this.editSeed = this.toRequest(item);
    this.editingKey.set(`edit:${item.pkid}`);
  }

  protected startNew(iso: string, slot: number): void {
    this.editSeed = this.blankSeed(iso, slot);
    this.editingKey.set(`new:${iso}:${slot}`);
  }

  protected startPaste(iso: string, slot: number): void {
    const copied = this.clipboard();
    this.editSeed = {
      ...this.blankSeed(iso, slot),
      promotionPkid: copied?.promotionPkid ?? 0,
      topic: copied?.topic ?? '',
      description: copied?.description ?? '',
    };
    this.editingKey.set(`new:${iso}:${slot}`);
  }

  protected copy(item: FeaturedPromoItem): void {
    this.clipboard.set({
      promotionPkid: item.promotionPkid,
      topic: item.topic,
      description: item.description,
    });
    this.messageService.add({ severity: 'info', summary: '已複製', detail: '可於空白位置貼上。' });
  }

  protected cancelEdit(): void {
    this.editingKey.set(null);
    this.editSeed = null;
  }

  private blankSeed(iso: string, slot: number): FeaturedPromoItemRequest {
    return {
      pkid: 0,
      scheduleOn: iso,
      trainingCenterPkid: this.activeCenter() ?? 0,
      slot,
      promotionPkid: 0,
      topic: '',
      description: '',
    };
  }

  private toRequest(item: FeaturedPromoItem): FeaturedPromoItemRequest {
    return {
      pkid: item.pkid,
      scheduleOn: item.scheduleOn,
      trainingCenterPkid: item.trainingCenterPkid,
      slot: item.slot,
      promotionPkid: item.promotionPkid,
      topic: item.topic,
      description: item.description,
    };
  }

  // ---------- Save / delete / move ----------

  protected onSave(request: FeaturedPromoItemRequest): void {
    const call = request.pkid > 0 ? this.service.update(request) : this.service.create(request);
    call.subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '上稿資料已儲存。' });
        this.search();
      },
      error: (err: { status?: number }) =>
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail: err?.status === 409 ? '此日期／位置已有上稿資料。' : '儲存上稿資料失敗。',
        }),
    });
  }

  protected confirmDelete(item: FeaturedPromoItem): void {
    this.confirmationService.confirm({
      header: '刪除上稿',
      message: `確定要刪除「${item.promotion?.promoCode ?? item.topic}」？`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: '刪除',
      rejectLabel: '取消',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.delete(item),
    });
  }

  private delete(item: FeaturedPromoItem): void {
    this.service.delete(item.pkid).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '上稿資料已刪除。' });
        this.search();
      },
      error: () =>
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '刪除上稿資料失敗。' }),
    });
  }

  /** `+` moves the row down (slot 1 → 2), `-` moves it up (slot 2 → 1). */
  protected move(item: FeaturedPromoItem, direction: 'up' | 'down'): void {
    this.service.move(item.pkid, direction).subscribe({
      next: () => this.search(),
      error: (err: { status?: number }) => {
        if (err?.status === 400) return; // Already at an edge — silently ignore.
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '移動位置失敗。' });
      },
    });
  }
}
