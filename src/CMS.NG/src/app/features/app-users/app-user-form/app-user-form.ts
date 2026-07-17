import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { CheckboxModule } from 'primeng/checkbox';
import { MultiSelectModule } from 'primeng/multiselect';
import { MessageModule } from 'primeng/message';
import { MessageService } from 'primeng/api';

import { AppUserRequest } from '@core/models/app-user.model';
import { LookupItem } from '@core/models/lookup-item.model';
import { AppUserService } from '@core/services/app-user.service';
import { LookupService } from '@core/services/lookup.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-app-user-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    CheckboxModule,
    MultiSelectModule,
    MessageModule,
    RowAuditBadge,
  ],
  templateUrl: './app-user-form.html',
  styleUrl: './app-user-form.scss',
})
export class AppUserForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(AppUserService);
  private readonly lookupService = inject(LookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly isEdit = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly roleOptions = signal<LookupItem[]>([]);

  protected pkid = 0;

  protected readonly form = this.fb.nonNullable.group({
    userId: ['', [Validators.required, Validators.maxLength(200)]],
    userName: ['', [Validators.required, Validators.maxLength(200)]],
    isActive: [true],
    rolePkids: [[] as number[]],
  });

  ngOnInit(): void {
    const pkidParam = this.route.snapshot.paramMap.get('pkid');
    this.pkid = Number(pkidParam ?? 0);
    this.isEdit.set(this.pkid > 0);

    this.loading.set(true);

    forkJoin({
      roles: this.lookupService.getAppRoles(),
      user: this.isEdit() ? this.service.getByPkid(this.pkid) : of(null),
    }).subscribe({
      next: ({ roles, user }) => {
        this.roleOptions.set(roles);

        if (user) {
          this.form.patchValue({
            userId: user.userId,
            userName: user.userName,
            isActive: user.isActive,
            rolePkids: user.roles.map((r) => r.pkid),
          });
          // UserId is the natural key referenced by AppUserRole — immutable once created.
          this.form.controls.userId.disable();
        }

        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入資料失敗。' });
      },
    });
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    // getRawValue() includes the disabled userId control on edit.
    const value = this.form.getRawValue();
    const request: AppUserRequest = {
      pkid: this.pkid,
      userId: value.userId.trim(),
      userName: value.userName.trim(),
      isActive: value.isActive,
      rolePkids: value.rolePkids ?? [],
    };

    this.saving.set(true);
    const request$ = this.isEdit() ? this.service.update(request) : this.service.create(request);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'success',
          summary: '成功',
          detail: this.isEdit() ? '使用者已更新。' : '使用者已新增。',
        });
        this.router.navigate(['/app-users']);
      },
      error: (err: { status?: number }) => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail: err?.status === 409 ? '帳號已存在。' : '儲存使用者失敗。',
        });
      },
    });
  }

  protected cancel(): void {
    this.router.navigate(['/app-users']);
  }

  protected invalid(control: 'userId' | 'userName'): boolean {
    const c = this.form.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }
}
