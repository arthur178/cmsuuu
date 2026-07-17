import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AppRole, AppRoleQuery } from '@core/models/app-role.model';
import { AppRoleService } from '@core/services/app-role.service';

const FILTERS_KEY = 'app-role-list-filters';
const SORT_KEY = 'app-role-list-sort';
const PAGE_KEY = 'app-role-list-page';

interface SortState {
  field: string;
  order: number;
}

@Component({
  selector: 'app-app-role-list',
  imports: [
    FormsModule,
    TableModule,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    InputNumberModule,
    TooltipModule,
  ],
  templateUrl: './app-role-list.html',
  styleUrl: './app-role-list.scss',
})
export class AppRoleList implements OnInit {
  private readonly service = inject(AppRoleService);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly roles = signal<AppRole[]>([]);
  protected readonly loading = signal(false);
  protected readonly filterVisible = signal(false);

  protected filters: AppRoleQuery = { keyword: null, permissionLevelFrom: null, permissionLevelTo: null };
  protected sort: SortState = { field: 'permissionLevel', order: 1 };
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
      next: (roles) => {
        this.roles.set(roles);
        this.loading.set(false);
        this.filterVisible.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '查詢角色失敗。' });
      },
    });
  }

  protected resetFilters(): void {
    this.filters = { keyword: null, permissionLevelFrom: null, permissionLevelTo: null };
    this.first = 0;
    sessionStorage.removeItem(PAGE_KEY);
    this.search();
  }

  // ---------- Actions ----------

  protected add(): void {
    this.router.navigate(['/app-roles/new']);
  }

  protected view(role: AppRole): void {
    this.router.navigate(['/app-roles', role.pkid]);
  }

  protected edit(role: AppRole): void {
    this.router.navigate(['/app-roles', role.pkid, 'edit']);
  }

  protected confirmDelete(role: AppRole): void {
    this.confirmationService.confirm({
      header: '刪除角色',
      message: `確定要刪除角色「${role.roleName}」嗎？`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: '刪除',
      rejectLabel: '取消',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.delete(role),
    });
  }

  private delete(role: AppRole): void {
    this.service.delete(role.pkid).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '角色已刪除。' });
        this.search();
      },
      error: () =>
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '刪除角色失敗。' }),
    });
  }
}
