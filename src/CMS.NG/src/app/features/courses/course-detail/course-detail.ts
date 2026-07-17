import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { ChipModule } from 'primeng/chip';
import { DecimalPipe } from '@angular/common';
import { MessageService } from 'primeng/api';

import { Course } from '@core/models/course.model';
import { CourseService } from '@core/services/course.service';
import { QrCode } from '@shared/qr-code/qr-code';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-course-detail',
  imports: [RouterLink, DecimalPipe, ButtonModule, TagModule, ChipModule, QrCode, RowAuditBadge],
  templateUrl: './course-detail.html',
  styleUrl: './course-detail.scss',
})
export class CourseDetail implements OnInit {
  private readonly service = inject(CourseService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly course = signal<Course | null>(null);
  protected readonly loading = signal(false);

  /** True when a child row blocks deletion (junction assignments don't count — they cascade). */
  protected readonly inUse = signal(false);

  /** Public course page the QR code points at — encodes pkid + CourseId. */
  protected readonly qrUrl = computed(() => {
    const c = this.course();
    return c ? `https://www.uuu.com.tw/Course/Show/${c.pkid}/${c.courseId}` : '';
  });

  ngOnInit(): void {
    const pkid = Number(this.route.snapshot.paramMap.get('pkid'));
    if (!pkid) {
      this.back();
      return;
    }

    this.loading.set(true);
    this.service.getByPkid(pkid).subscribe({
      next: (course) => {
        this.course.set(course);
        this.inUse.set(
          course.faqCount > 0 ||
            course.relatedLinkCount > 0 ||
            course.hotCourseCount > 0 ||
            course.recommCount > 0,
        );
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入課程失敗。' });
      },
    });
  }

  protected edit(): void {
    const course = this.course();
    if (course) this.router.navigate(['/courses', course.pkid, 'edit']);
  }

  /** Open the print-only buyer sheet, which renders allowlisted fields and triggers Save-as-PDF. */
  protected exportPdf(): void {
    const course = this.course();
    if (course) this.router.navigate(['/courses', course.pkid, 'sheet']);
  }

  protected back(): void {
    this.router.navigate(['/courses']);
  }
}
