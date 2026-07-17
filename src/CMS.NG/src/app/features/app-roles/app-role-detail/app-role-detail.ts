import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { MessageService } from 'primeng/api';

import { AppRole } from '@core/models/app-role.model';
import { AppRoleService } from '@core/services/app-role.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-app-role-detail',
  imports: [ButtonModule, TagModule, RowAuditBadge],
  templateUrl: './app-role-detail.html',
  styleUrl: './app-role-detail.scss',
})
export class AppRoleDetail implements OnInit {
  private readonly service = inject(AppRoleService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly role = signal<AppRole | null>(null);
  protected readonly loading = signal(false);

  ngOnInit(): void {
    const pkid = Number(this.route.snapshot.paramMap.get('pkid'));
    if (!pkid) {
      this.back();
      return;
    }

    this.loading.set(true);
    this.service.getByPkid(pkid).subscribe({
      next: (role) => {
        this.role.set(role);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入角色失敗。' });
      },
    });
  }

  protected edit(): void {
    const role = this.role();
    if (role) this.router.navigate(['/app-roles', role.pkid, 'edit']);
  }

  protected back(): void {
    this.router.navigate(['/app-roles']);
  }
}
