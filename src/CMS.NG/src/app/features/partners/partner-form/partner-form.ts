import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageService } from 'primeng/api';

import { PartnerRequest } from '@core/models/partner.model';
import { PartnerService } from '@core/services/partner.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

type ControlName =
  | 'name'
  | 'appKey'
  | 'nameOnPartnerMenu'
  | 'nameOnCourseDetailPage'
  | 'displayOrder';

@Component({
  selector: 'app-partner-form',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, InputNumberModule, RowAuditBadge],
  templateUrl: './partner-form.html',
  styleUrl: './partner-form.scss',
})
export class PartnerForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(PartnerService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly isEdit = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);

  protected pkid = 0;

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(50)]],
    appKey: ['', [Validators.required, Validators.maxLength(10)]],
    nameOnPartnerMenu: ['', [Validators.required, Validators.maxLength(200)]],
    nameOnCourseDetailPage: ['', [Validators.required, Validators.maxLength(50)]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
    imageFilename: ['', [Validators.maxLength(50)]],
  });

  ngOnInit(): void {
    const pkidParam = this.route.snapshot.paramMap.get('pkid');
    this.pkid = Number(pkidParam ?? 0);
    this.isEdit.set(this.pkid > 0);

    // No lookups to load — Partner has no foreign keys, so there is no forkJoin here.
    if (!this.isEdit()) return;

    this.loading.set(true);
    this.service.getByPkid(this.pkid).subscribe({
      next: (partner) => {
        this.form.patchValue({
          name: partner.name,
          appKey: partner.appKey,
          nameOnPartnerMenu: partner.nameOnPartnerMenu,
          nameOnCourseDetailPage: partner.nameOnCourseDetailPage,
          displayOrder: partner.displayOrder,
          imageFilename: partner.imageFilename ?? '',
        });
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

    const value = this.form.getRawValue();
    const request: PartnerRequest = {
      pkid: this.pkid,
      name: value.name.trim(),
      appKey: value.appKey.trim(),
      nameOnPartnerMenu: value.nameOnPartnerMenu.trim(),
      nameOnCourseDetailPage: value.nameOnCourseDetailPage.trim(),
      displayOrder: value.displayOrder,
      // ImageFilename is nullable in the DB — an empty box means no image, not an empty string.
      imageFilename: value.imageFilename?.trim() || null,
    };

    this.saving.set(true);
    const request$ = this.isEdit() ? this.service.update(request) : this.service.create(request);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'success',
          summary: '成功',
          detail: this.isEdit() ? '合作廠商已更新。' : '合作廠商已新增。',
        });
        this.router.navigate(['/partners']);
      },
      error: () => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail: '儲存合作廠商失敗。',
        });
      },
    });
  }

  protected cancel(): void {
    this.router.navigate(['/partners']);
  }

  protected invalid(control: ControlName): boolean {
    const c = this.form.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }
}
