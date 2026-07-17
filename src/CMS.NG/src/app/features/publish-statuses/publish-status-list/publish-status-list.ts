import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService, MessageService } from 'primeng/api';

import { PublishStatus, PublishStatusQuery } from '@core/models/publish-status.model';
import { PublishStatusService } from '@core/services/publish-status.service';

const FILTERS_KEY = 'publish-status-list-filters';
const SORT_KEY = 'publish-status-list-sort';
const PAGE_KEY = 'publish-status-list-page';

interface SortState {
  field: string;
  order: number;
}

@Component({
  selector: 'app-publish-status-list',
  imports: [
    FormsModule,
    TableModule,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    SelectModule,
    TagModule,
    TooltipModule,
  ],
  templateUrl: './publish-status-list.html',
  styleUrl: './publish-status-list.scss',
})
export class PublishStatusList implements OnInit {
  private readonly service = inject(PublishStatusService);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly statuses = signal<PublishStatus[]>([]);
  protected readonly loading = signal(false);
  protected readonly filterVisible = signal(false);

  /** Tri-state options for the three bit filters. */
  protected readonly flagOptions = [
    { label: '全部', value: null },
    { label: '是', value: true },
    { label: '否', value: false },
  ];

  protected filters: PublishStatusQuery = {
    keyword: null,
    isDraft: null,
    isPublished: null,
    isDiscontinued: null,
  };
  protected sort: SortState = { field: 'pkid', order: 1 };
  protected first = 0;
  protected rows = 20;

  ngOnInit(): void {
    this.restoreState();
    this.search();
  }

  // ---------- Session state ----------

  private restoreState(): void {
    const filters = sessionStorage.getItem(FILTERS_KEY);
    if (filters) this.filters = { ...this.filters, ...JSON.parse(filters) };

    const sort = sessionStorage.getItem(SORT_KEY);
    if (sort) this.sort = JSON.parse(sort);

    const page = sessionStorage.getItem(PAGE_KEY);
    if (page) {
      const parsed = JSON.parse(page) as { first: number; rows: number };
      this.first = parsed.first ?? 0;
      this.rows = parsed.rows ?? 20;
    }
  }

  protected onSort(event: { field?: string | string[] | null; order?: number | null }): void {
    const field = Array.isArray(event.field) ? event.field[0] : event.field;
    if (!field) return;
    this.sort = { field, order: event.order ?? 1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  protected onPage(event: { first?: number; rows?: number }): void {
    this.first = event.first ?? 0;
    this.rows = event.rows ?? 20;
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: this.first, rows: this.rows }));
  }

  // ---------- Data ----------

  protected search(): void {
    this.loading.set(true);
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify(this.filters));

    this.service.query(this.filters).subscribe({
      next: (statuses) => {
        this.statuses.set(statuses);
        this.loading.set(false);
        this.filterVisible.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '查詢發布狀態失敗。' });
      },
    });
  }

  protected resetFilters(): void {
    this.filters = { keyword: null, isDraft: null, isPublished: null, isDiscontinued: null };
    this.first = 0;
    sessionStorage.removeItem(PAGE_KEY);
    this.search();
  }

  // ---------- Actions ----------

  protected add(): void {
    this.router.navigate(['/publish-statuses/new']);
  }

  protected view(status: PublishStatus): void {
    this.router.navigate(['/publish-statuses', status.pkid]);
  }

  protected edit(status: PublishStatus): void {
    this.router.navigate(['/publish-statuses', status.pkid, 'edit']);
  }

  protected confirmDelete(status: PublishStatus): void {
    this.confirmationService.confirm({
      header: '刪除發布狀態',
      message: `確定要刪除主代碼 <b>${status.pkid}</b>「${status.description}」？`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: '刪除',
      rejectLabel: '取消',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.delete(status),
    });
  }

  private delete(status: PublishStatus): void {
    this.service.delete(status.pkid).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '發布狀態已刪除。' });
        this.search();
      },
      error: (err: { status?: number }) =>
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail:
            err?.status === 409
              ? '此發布狀態已被課程或活動使用，無法刪除。'
              : '刪除發布狀態失敗。',
        }),
    });
  }
}
