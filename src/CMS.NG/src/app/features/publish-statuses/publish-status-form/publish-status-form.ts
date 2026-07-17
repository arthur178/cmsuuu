import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageService } from 'primeng/api';

import { PublishStatusRequest } from '@core/models/publish-status.model';
import { PublishStatusService } from '@core/services/publish-status.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-publish-status-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    InputTextModule,
    InputNumberModule,
    RowAuditBadge,
  ],
  templateUrl: './publish-status-form.html',
  styleUrl: './publish-status-form.scss',
})
export class PublishStatusForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(PublishStatusService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly isEdit = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);

  protected pkid = 0;

  protected readonly form = this.fb.nonNullable.group({
    // PublishStatus.pkid has no IDENTITY — the user picks it on add, and it is frozen on edit.
    pkid: [null as number | null, [Validators.required, Validators.min(1), Validators.max(255)]],
    description: ['', [Validators.required, Validators.maxLength(50)]],
    isDraft: [false],
    isPublished: [false],
    isDiscontinued: [false],
  });

  ngOnInit(): void {
    const pkidParam = this.route.snapshot.paramMap.get('pkid');
    this.pkid = Number(pkidParam ?? 0);
    this.isEdit.set(this.pkid > 0);

    // No lookups to load — PublishStatus has no foreign keys, so there is no forkJoin here.
    if (!this.isEdit()) return;

    this.loading.set(true);
    this.service.getByPkid(this.pkid).subscribe({
      next: (status) => {
        this.form.patchValue({
          pkid: status.pkid,
          description: status.description,
          isDraft: status.isDraft,
          isPublished: status.isPublished,
          isDiscontinued: status.isDiscontinued,
        });
        // pkid is the natural key referenced by Course and Promotion2 — immutable once created.
        this.form.controls.pkid.disable();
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

    // getRawValue() includes the disabled pkid control on edit.
    const value = this.form.getRawValue();
    const request: PublishStatusRequest = {
      pkid: Number(value.pkid),
      description: value.description.trim(),
      isDraft: value.isDraft,
      isPublished: value.isPublished,
      isDiscontinued: value.isDiscontinued,
    };

    this.saving.set(true);
    const request$ = this.isEdit() ? this.service.update(request) : this.service.create(request);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'success',
          summary: '成功',
          detail: this.isEdit() ? '發布狀態已更新。' : '發布狀態已新增。',
        });
        this.router.navigate(['/publish-statuses']);
      },
      error: (err: { status?: number }) => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail: err?.status === 409 ? '主代碼已存在。' : '儲存發布狀態失敗。',
        });
      },
    });
  }

  protected cancel(): void {
    this.router.navigate(['/publish-statuses']);
  }

  protected invalid(control: 'pkid' | 'description'): boolean {
    const c = this.form.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }
}
