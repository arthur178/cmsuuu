import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService, MessageService } from 'primeng/api';

import { Partner, PartnerQuery } from '@core/models/partner.model';
import { PartnerService } from '@core/services/partner.service';

const FILTERS_KEY = 'partner-list-filters';
const SORT_KEY = 'partner-list-sort';
const PAGE_KEY = 'partner-list-page';

interface SortState {
  field: string;
  order: number;
}

@Component({
  selector: 'app-partner-list',
  imports: [
    FormsModule,
    TableModule,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    TooltipModule,
  ],
  templateUrl: './partner-list.html',
  styleUrl: './partner-list.scss',
})
export class PartnerList implements OnInit {
  private readonly service = inject(PartnerService);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly partners = signal<Partner[]>([]);
  protected readonly loading = signal(false);
  protected readonly filterVisible = signal(false);

  protected filters: PartnerQuery = { keyword: null };
  protected sort: SortState = { field: 'displayOrder', order: 1 };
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
      next: (partners) => {
        this.partners.set(partners);
        this.loading.set(false);
        this.filterVisible.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '查詢合作廠商失敗。' });
      },
    });
  }

  protected resetFilters(): void {
    this.filters = { keyword: null };
    this.first = 0;
    sessionStorage.removeItem(PAGE_KEY);
    this.search();
  }

  // ---------- Actions ----------

  protected add(): void {
    this.router.navigate(['/partners/new']);
  }

  protected view(partner: Partner): void {
    this.router.navigate(['/partners', partner.pkid]);
  }

  protected edit(partner: Partner): void {
    this.router.navigate(['/partners', partner.pkid, 'edit']);
  }

  protected confirmDelete(partner: Partner): void {
    this.confirmationService.confirm({
      header: '刪除合作廠商',
      message: `確定要刪除主代碼 <b>${partner.pkid}</b>「${partner.name}」？`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: '刪除',
      rejectLabel: '取消',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.delete(partner),
    });
  }

  private delete(partner: Partner): void {
    this.service.delete(partner.pkid).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '合作廠商已刪除。' });
        this.search();
      },
      error: (err: { status?: number }) =>
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail:
            err?.status === 409
              ? '此合作廠商已被課程、認證、課程群組、活動或說明會使用，無法刪除。'
              : '刪除合作廠商失敗。',
        }),
    });
  }
}
