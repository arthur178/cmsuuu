import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';

import { CourseService } from '@core/services/course.service';
import { BuyerSheet, buildBuyerSheet, sanitizeTitle } from './buyer-sheet';

/**
 * Print-only buyer sheet for a single course. Renders ONLY the allowlisted fields
 * from {@link buildBuyerSheet}, sets a buyer-safe document title, and hands off to
 * the browser's Save-as-PDF flow via {@link Window.print}. No internal codes/counts.
 */
@Component({
  selector: 'app-course-sheet',
  imports: [],
  templateUrl: './course-sheet.html',
  styleUrl: './course-sheet.scss',
})
export class CourseSheet implements OnInit, OnDestroy {
  private readonly service = inject(CourseService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly sheet = signal<BuyerSheet | null>(null);
  // Local (not UTC) calendar day — the reps and buyers are in Taiwan (UTC+8), so a UTC date
  // would print the previous day for any sheet made between 00:00 and 08:00 Taiwan time.
  protected readonly generatedOn = localIsoDate(new Date());

  private printTimer?: ReturnType<typeof setTimeout>;
  private previousTitle = '';

  ngOnInit(): void {
    // Global body class lets styles.scss hide the app shell (sidebar/topbar) when printing.
    document.body.classList.add('printing-course-sheet');
    // Capture the tab title so it can be restored on the way out (we overwrite it below to
    // pre-fill the Save-as-PDF filename).
    this.previousTitle = document.title;

    const pkid = Number(this.route.snapshot.paramMap.get('pkid'));
    if (!pkid) {
      void this.router.navigate(['/courses']);
      return;
    }

    this.service.getByPkid(pkid).subscribe({
      next: (course) => {
        const sheet = buildBuyerSheet(course);
        this.sheet.set(sheet);
        // Pre-fills the Save-as-PDF filename with the sanitized course title, not the internal id.
        document.title = sanitizeTitle(sheet.title) || '課程資料';
        // Let the view render the allowlisted fields, then open the browser print dialog.
        this.printTimer = setTimeout(() => window.print(), 0);
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入課程失敗。' });
      },
    });
  }

  ngOnDestroy(): void {
    document.body.classList.remove('printing-course-sheet');
    document.title = this.previousTitle;
    clearTimeout(this.printTimer);
  }
}

/** Local (not UTC) yyyy-MM-dd, so 產生日期 matches the rep's Taiwan calendar day. */
function localIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
