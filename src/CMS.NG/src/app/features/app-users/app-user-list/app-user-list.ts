import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AppUser, AppUserQuery } from '@core/models/app-user.model';
import { LookupItem } from '@core/models/lookup-item.model';
import { AppUserService } from '@core/services/app-user.service';
import { LookupService } from '@core/services/lookup.service';

const FILTERS_KEY = 'app-user-list-filters';
const SORT_KEY = 'app-user-list-sort';
const PAGE_KEY = 'app-user-list-page';

interface SortState {
  field: string;
  order: number;
}

const EMPTY_FILTERS: AppUserQuery = { keyword: null, isActive: null, rolePkid: null };

@Component({
  selector: 'app-app-user-list',
  imports: [
    FormsModule,
    DatePipe,
    TableModule,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    SelectModule,
    TagModule,
    TooltipModule,
  ],
  templateUrl: './app-user-list.html',
  styleUrl: './app-user-list.scss',
})
export class AppUserList implements OnInit {
  private readonly service = inject(AppUserService);
  private readonly lookupService = inject(LookupService);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly users = signal<AppUser[]>([]);
  protected readonly loading = signal(false);
  protected readonly filterVisible = signal(false);
  protected readonly roleOptions = signal<LookupItem[]>([]);

  protected readonly activeOptions = [
    { label: '全部', value: null },
    { label: '啟用', value: true },
    { label: '停用', value: false },
  ];

  protected filters: AppUserQuery = { ...EMPTY_FILTERS };
  protected sort: SortState = { field: 'userId', order: 1 };
  protected first = 0;
  protected rows = 20;

  ngOnInit(): void {
    this.restoreState();
    this.lookupService.getAppRoles().subscribe((roles) => this.roleOptions.set(roles));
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
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
        this.filterVisible.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '查詢使用者失敗。' });
      },
    });
  }

  protected resetFilters(): void {
    this.filters = { ...EMPTY_FILTERS };
    this.first = 0;
    sessionStorage.removeItem(PAGE_KEY);
    this.search();
  }

  // ---------- Actions ----------

  protected add(): void {
    this.router.navigate(['/app-users/new']);
  }

  protected view(user: AppUser): void {
    this.router.navigate(['/app-users', user.pkid]);
  }

  protected edit(user: AppUser): void {
    this.router.navigate(['/app-users', user.pkid, 'edit']);
  }

  protected confirmDelete(user: AppUser): void {
    this.confirmationService.confirm({
      header: '刪除使用者',
      message: `確定要刪除使用者「${user.userName}」（${user.userId}）嗎？`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: '刪除',
      rejectLabel: '取消',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.delete(user),
    });
  }

  private delete(user: AppUser): void {
    this.service.delete(user.pkid).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '使用者已刪除。' });
        this.search();
      },
      error: () =>
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '刪除使用者失敗。' }),
    });
  }
}
