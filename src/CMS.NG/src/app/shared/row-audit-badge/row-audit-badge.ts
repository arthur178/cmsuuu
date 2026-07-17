import { Component, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';

import { RowAuditEntry } from '@core/models/row-audit.model';
import { RowAuditService } from '@core/services/row-audit.service';

/**
 * Reusable "異動紀錄 History" badge for any record. Given a table name and pkid it fetches that record's
 * RowAudit history, surfaces the most recent change inline on the badge, and opens a dialog with the
 * full trail on click. Drop it into a detail/form page's toolbar and pass the page's table + pkid.
 *
 * The endpoint returns rows newest-first, so the latest change is the head of the list. With no pkid
 * yet (e.g. an unsaved new record) it skips the fetch and shows the neutral "no history" state.
 */
@Component({
  selector: 'app-row-audit-badge',
  imports: [DatePipe, ButtonModule, DialogModule],
  templateUrl: './row-audit-badge.html',
  styleUrl: './row-audit-badge.scss',
})
export class RowAuditBadge implements OnChanges {
  private readonly service = inject(RowAuditService);

  /** The audited table, e.g. "Course" — must match what the backend writes to RowAudit.TableName. */
  @Input({ required: true }) tableName = '';

  /** The record's pkid. 0/undefined (an unsaved record) skips the fetch and shows "no history". */
  @Input({ required: true }) pkid = 0;

  protected readonly entries = signal<RowAuditEntry[]>([]);
  protected readonly loaded = signal(false);
  protected readonly dialogVisible = signal(false);

  /** The most recent change — the head of the newest-first list, or null when there is no history. */
  protected readonly latest = computed<RowAuditEntry | null>(() => this.entries()[0] ?? null);

  ngOnChanges(): void {
    this.load();
  }

  private load(): void {
    if (!this.tableName || !this.pkid) {
      this.entries.set([]);
      this.loaded.set(true);
      return;
    }

    this.service.getForRecord(this.tableName, this.pkid).subscribe({
      next: (rows) => {
        this.entries.set(rows);
        this.loaded.set(true);
      },
      error: () => {
        this.entries.set([]);
        this.loaded.set(true);
      },
    });
  }

  protected openDialog(): void {
    this.dialogVisible.set(true);
  }
}
