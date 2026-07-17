import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageService } from 'primeng/api';

import { CourseGroup } from '@core/models/course-group.model';
import { CourseGroupService } from '@core/services/course-group.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-course-group-detail',
  imports: [ButtonModule, RowAuditBadge],
  templateUrl: './course-group-detail.html',
  styleUrl: './course-group-detail.scss',
})
export class CourseGroupDetail implements OnInit {
  private readonly service = inject(CourseGroupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly group = signal<CourseGroup | null>(null);
  protected readonly loading = signal(false);

  /** True when a course or partner-course-group references this group — delete is refused with 409. */
  protected readonly inUse = signal(false);

  ngOnInit(): void {
    const pkid = Number(this.route.snapshot.paramMap.get('pkid'));
    if (!pkid) {
      this.back();
      return;
    }

    this.loading.set(true);
    this.service.getByPkid(pkid).subscribe({
      next: (group) => {
        this.group.set(group);
        this.inUse.set(group.courseCount > 0 || group.partnerCourseGroupCount > 0);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入課程群組失敗。' });
      },
    });
  }

  protected edit(): void {
    const group = this.group();
    if (group) this.router.navigate(['/course-groups', group.pkid, 'edit']);
  }

  protected back(): void {
    this.router.navigate(['/course-groups']);
  }
}
