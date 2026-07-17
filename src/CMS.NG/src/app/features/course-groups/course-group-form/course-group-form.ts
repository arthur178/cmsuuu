import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';

import { CourseGroupRequest } from '@core/models/course-group.model';
import { CourseGroupService } from '@core/services/course-group.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-course-group-form',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, RowAuditBadge],
  templateUrl: './course-group-form.html',
  styleUrl: './course-group-form.scss',
})
export class CourseGroupForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(CourseGroupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly isEdit = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);

  protected pkid = 0;

  // Description is the only writable column in the table.
  protected readonly form = this.fb.nonNullable.group({
    description: ['', [Validators.required, Validators.maxLength(100)]],
  });

  ngOnInit(): void {
    const pkidParam = this.route.snapshot.paramMap.get('pkid');
    this.pkid = Number(pkidParam ?? 0);
    this.isEdit.set(this.pkid > 0);

    // No lookups to load — CourseGroup has no foreign keys, so there is no forkJoin here.
    if (!this.isEdit()) return;

    this.loading.set(true);
    this.service.getByPkid(this.pkid).subscribe({
      next: (group) => {
        this.form.patchValue({ description: group.description });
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

    const request: CourseGroupRequest = {
      pkid: this.pkid,
      description: this.form.getRawValue().description.trim(),
    };

    this.saving.set(true);
    const request$ = this.isEdit() ? this.service.update(request) : this.service.create(request);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'success',
          summary: '成功',
          detail: this.isEdit() ? '課程群組已更新。' : '課程群組已新增。',
        });
        this.router.navigate(['/course-groups']);
      },
      error: () => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail: '儲存課程群組失敗。',
        });
      },
    });
  }

  protected cancel(): void {
    this.router.navigate(['/course-groups']);
  }

  protected invalid(control: 'description'): boolean {
    const c = this.form.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }
}
