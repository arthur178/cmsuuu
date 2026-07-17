import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AppUser } from '@core/models/app-user.model';
import { AppUserService } from '@core/services/app-user.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-app-user-detail',
  imports: [DatePipe, ButtonModule, TagModule, RowAuditBadge],
  templateUrl: './app-user-detail.html',
  styleUrl: './app-user-detail.scss',
})
export class AppUserDetail implements OnInit {
  private readonly service = inject(AppUserService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly user = signal<AppUser | null>(null);
  protected readonly loading = signal(false);

  ngOnInit(): void {
    const pkid = Number(this.route.snapshot.paramMap.get('pkid'));
    if (!pkid) {
      this.back();
      return;
    }
    this.load(pkid);
  }

  private load(pkid: number): void {
    this.loading.set(true);
    this.service.getByPkid(pkid).subscribe({
      next: (user) => {
        this.user.set(user);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入使用者失敗。' });
      },
    });
  }

  protected edit(): void {
    const user = this.user();
    if (user) this.router.navigate(['/app-users', user.pkid, 'edit']);
  }

  protected confirmResetPassword(): void {
    const user = this.user();
    if (!user) return;

    this.confirmationService.confirm({
      header: '重設密碼',
      message: `確定要將「${user.userName}」（${user.userId}）的密碼重設為系統預設密碼嗎？`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: '重設',
      rejectLabel: '取消',
      accept: () => this.resetPassword(user.pkid),
    });
  }

  private resetPassword(pkid: number): void {
    this.service.resetPassword(pkid).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '密碼已重設為系統預設值。' });
        this.load(pkid);
      },
      error: () =>
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '重設密碼失敗。' }),
    });
  }

  protected back(): void {
    this.router.navigate(['/app-users']);
  }
}
