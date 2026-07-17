import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { forkJoin, switchMap } from 'rxjs';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { CheckboxModule } from 'primeng/checkbox';
import { AutoFocusModule } from 'primeng/autofocus';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { DecimalPipe } from '@angular/common';
import { ConfirmationService, MessageService } from 'primeng/api';

import { Course, CourseQuery, CourseRequest } from '@core/models/course.model';
import { LookupItem } from '@core/models/lookup-item.model';
import { CourseService } from '@core/services/course.service';
import { LookupService } from '@core/services/lookup.service';
import { parseIso, toIso } from '@core/utils/date.util';

const FILTERS_KEY = 'course-list-filters';
const SORT_KEY = 'course-list-sort';
const PAGE_KEY = 'course-list-page';

interface SortState {
  field: string;
  order: number;
}

/** The columns the list table lets you edit in place. The three FK / PK columns are excluded. */
export type EditableField =
  | 'displayOrder'
  | 'courseId'
  | 'prodCourseId'
  | 'title'
  | 'publishStatusPkid'
  | 'scheduleOn'
  | 'scheduleOff'
  | 'hour'
  | 'listPrice'
  | 'learningCredit'
  | 'canRepeat';

/** Which cell (row + column) is currently open for editing. */
interface EditingCell {
  pkid: number;
  field: EditableField;
}

/** A validated, normalized value ready to persist, or a message explaining why it was rejected. */
type Validation =
  | { ok: true; value: string | number | boolean }
  | { ok: false; message: string };

/** Drawer-bound filter shape — dates are Date objects here, ISO strings on the wire. */
interface FilterModel {
  keyword: string | null;
  partnerPkid: number | null;
  courseGroupPkid: number | null;
  publishStatusPkid: number | null;
  scheduleOnFrom: Date | null;
  scheduleOnTo: Date | null;
  scheduleOffFrom: Date | null;
  scheduleOffTo: Date | null;
  canRepeat: boolean | null;
}

function emptyFilters(): FilterModel {
  return {
    keyword: null,
    partnerPkid: null,
    courseGroupPkid: null,
    publishStatusPkid: null,
    scheduleOnFrom: null,
    scheduleOnTo: null,
    scheduleOffFrom: null,
    scheduleOffTo: null,
    canRepeat: null,
  };
}

@Component({
  selector: 'app-course-list',
  imports: [
    FormsModule,
    DecimalPipe,
    TableModule,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    DatePickerModule,
    CheckboxModule,
    AutoFocusModule,
    TagModule,
    TooltipModule,
  ],
  templateUrl: './course-list.html',
  styleUrl: './course-list.scss',
})
export class CourseList implements OnInit {
  private readonly service = inject(CourseService);
  private readonly lookupService = inject(LookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly courses = signal<Course[]>([]);
  protected readonly loading = signal(false);
  protected readonly filterVisible = signal(false);

  protected readonly partnerOptions = signal<LookupItem[]>([]);
  protected readonly courseGroupOptions = signal<LookupItem[]>([]);
  protected readonly publishStatusOptions = signal<LookupItem[]>([]);

  // ---------- Inline editing ----------

  /** The cell currently in edit mode, or null. */
  protected readonly editing = signal<EditingCell | null>(null);
  /** Inline validation message for the open cell; keeps it in edit mode while set. */
  protected readonly editError = signal<string | null>(null);
  /** True while a save round-trip is in flight. */
  protected readonly savingEdit = signal(false);
  /** Working value bound to the active editor. Date fields hold a `Date`; others their native type. */
  protected editValue: string | number | boolean | Date | null = null;

  protected readonly canRepeatOptions = [
    { label: '全部', value: null },
    { label: '是', value: true },
    { label: '否', value: false },
  ];

  protected filters: FilterModel = emptyFilters();
  protected sort: SortState = { field: 'displayOrder', order: 1 };
  protected first = 0;
  protected rows = 20;

  ngOnInit(): void {
    this.restoreState();

    // Lookups first — the table renders FK labels, and saved filters must be restored after the
    // dropdowns have options to match against.
    this.loading.set(true);
    forkJoin({
      partners: this.lookupService.getPartners(),
      courseGroups: this.lookupService.getCourseGroups(),
      publishStatuses: this.lookupService.getPublishStatuses(),
    }).subscribe({
      next: ({ partners, courseGroups, publishStatuses }) => {
        this.partnerOptions.set(partners);
        this.courseGroupOptions.set(courseGroups);
        this.publishStatusOptions.set(publishStatuses);
        this.applyIncomingParams();
        this.search();
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入查詢選項失敗。' });
      },
    });
  }

  // ---------- Session state ----------

  private restoreState(): void {
    const saved = sessionStorage.getItem(FILTERS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as CourseQuery;
      this.filters = {
        ...emptyFilters(),
        keyword: parsed.keyword ?? null,
        partnerPkid: parsed.partnerPkid ?? null,
        courseGroupPkid: parsed.courseGroupPkid ?? null,
        publishStatusPkid: parsed.publishStatusPkid ?? null,
        scheduleOnFrom: parseIso(parsed.scheduleOnFrom),
        scheduleOnTo: parseIso(parsed.scheduleOnTo),
        scheduleOffFrom: parseIso(parsed.scheduleOffFrom),
        scheduleOffTo: parseIso(parsed.scheduleOffTo),
        canRepeat: parsed.canRepeat ?? null,
      };
    }

    const sort = sessionStorage.getItem(SORT_KEY);
    if (sort) this.sort = JSON.parse(sort);

    const page = sessionStorage.getItem(PAGE_KEY);
    if (page) {
      const parsed = JSON.parse(page) as { first: number; rows: number };
      this.first = parsed.first ?? 0;
      this.rows = parsed.rows ?? 20;
    }
  }

  /** Cross-entity navigation (from Partner / CourseGroup / PublishStatus) overrides saved filters. */
  private applyIncomingParams(): void {
    const params = this.route.snapshot.queryParamMap;
    const partnerPkid = params.get('partnerPkid');
    const courseGroupPkid = params.get('courseGroupPkid');
    const publishStatusPkid = params.get('publishStatusPkid');

    if (!partnerPkid && !courseGroupPkid && !publishStatusPkid) return;

    this.filters = emptyFilters();
    if (partnerPkid) this.filters.partnerPkid = Number(partnerPkid);
    if (courseGroupPkid) this.filters.courseGroupPkid = Number(courseGroupPkid);
    if (publishStatusPkid) this.filters.publishStatusPkid = Number(publishStatusPkid);
    this.first = 0;
  }

  protected onSort(event: { field?: string | string[] | null; order?: number | null }): void {
    const field = Array.isArray(event.field) ? event.field[0] : event.field;
    if (!field) return;
    this.sort = { field, order: event.order ?? 1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  protected onPage(event: { first?: number; rows?: number }): void {
    this.first = event.first ?? 0;
    this.rows = event.rows ?? 20;
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: this.first, rows: this.rows }));
  }

  // ---------- Data ----------

  /** Dates go over the wire as local-component ISO strings — never via toISOString(). */
  private toQuery(): CourseQuery {
    return {
      keyword: this.filters.keyword,
      partnerPkid: this.filters.partnerPkid,
      courseGroupPkid: this.filters.courseGroupPkid,
      publishStatusPkid: this.filters.publishStatusPkid,
      scheduleOnFrom: toIso(this.filters.scheduleOnFrom),
      scheduleOnTo: toIso(this.filters.scheduleOnTo),
      scheduleOffFrom: toIso(this.filters.scheduleOffFrom),
      scheduleOffTo: toIso(this.filters.scheduleOffTo),
      canRepeat: this.filters.canRepeat,
    };
  }

  protected search(): void {
    this.loading.set(true);
    const query = this.toQuery();
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify(query));

    this.service.query(query).subscribe({
      next: (courses) => {
        this.courses.set(courses);
        this.loading.set(false);
        this.filterVisible.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '查詢課程失敗。' });
      },
    });
  }

  protected resetFilters(): void {
    this.filters = emptyFilters();
    this.first = 0;
    sessionStorage.removeItem(PAGE_KEY);
    this.search();
  }

  // ---------- Actions ----------

  protected add(): void {
    this.router.navigate(['/courses/new']);
  }

  protected view(course: Course): void {
    this.router.navigate(['/courses', course.pkid]);
  }

  protected edit(course: Course): void {
    this.router.navigate(['/courses', course.pkid, 'edit']);
  }

  /** True when the API will refuse the delete (409). The junctions are excluded — they cascade. */
  protected inUse(course: Course): boolean {
    return (
      course.faqCount > 0 ||
      course.relatedLinkCount > 0 ||
      course.hotCourseCount > 0 ||
      course.recommCount > 0
    );
  }

  protected confirmDelete(course: Course): void {
    this.confirmationService.confirm({
      header: '刪除課程',
      message: `確定要刪除主代碼 <b>${course.pkid}</b>「${course.title}」？`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: '刪除',
      rejectLabel: '取消',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.delete(course),
    });
  }

  private delete(course: Course): void {
    this.service.delete(course.pkid).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: '成功', detail: '課程已刪除。' });
        this.search();
      },
      error: (err: { status?: number }) =>
        this.messageService.add({
          severity: 'error',
          summary: '錯誤',
          detail:
            err?.status === 409
              ? '此課程已被課程問答、相關連結、熱門課程或推薦課程使用，無法刪除。'
              : '刪除課程失敗。',
        }),
    });
  }

  // ---------- Inline editing ----------

  protected isEditing(course: Course, field: EditableField): boolean {
    const cell = this.editing();
    return cell !== null && cell.pkid === course.pkid && cell.field === field;
  }

  /**
   * Enter edit mode for one cell (double-click only — the template binds this to `dblclick`, so a
   * single click never edits). Seeds the working value from the row; date fields become a `Date`.
   */
  protected startEdit(course: Course, field: EditableField): void {
    this.editValue = field === 'scheduleOn' || field === 'scheduleOff'
      ? parseIso(course[field])
      : (course[field] as string | number | boolean);
    this.editError.set(null);
    this.editing.set({ pkid: course.pkid, field });
  }

  protected cancelEdit(): void {
    this.editing.set(null);
    this.editError.set(null);
  }

  /**
   * Called when the editor loses focus. Validates first: on failure the cell stays in edit mode
   * with an inline error and nothing is sent. On success the change is persisted.
   */
  protected commit(course: Course, field: EditableField): void {
    if (this.savingEdit()) return;

    const result = this.validate(course, field, this.editValue);
    if (!result.ok) {
      this.editError.set(result.message);
      return;
    }

    this.persist(course, field, result.value);
  }

  /** Validate + normalize the working value for `field`. */
  private validate(
    course: Course,
    field: EditableField,
    raw: string | number | boolean | Date | null,
  ): Validation {
    switch (field) {
      case 'title':
      case 'courseId':
      case 'prodCourseId': {
        const text = (raw ?? '').toString().trim();
        if (!text) return { ok: false, message: '此欄位為必填，不可清空。' };
        return { ok: true, value: text };
      }

      case 'displayOrder':
      case 'hour':
      case 'listPrice':
      case 'learningCredit': {
        if (raw === null || raw === '') return { ok: false, message: '請輸入數字。' };
        const num = typeof raw === 'number' ? raw : Number(raw);
        if (Number.isNaN(num)) return { ok: false, message: '請輸入有效數字。' };
        if (num < 0) return { ok: false, message: '數值不可為負數。' };
        return { ok: true, value: num };
      }

      case 'publishStatusPkid': {
        const pkid = Number(raw);
        if (!pkid || Number.isNaN(pkid)) return { ok: false, message: '請選擇上架狀態。' };
        return { ok: true, value: pkid };
      }

      case 'scheduleOn':
      case 'scheduleOff': {
        const date = raw instanceof Date ? raw : parseIso(raw as string);
        if (!date || Number.isNaN(date.getTime())) return { ok: false, message: '請輸入有效日期。' };
        const iso = toIso(date)!;
        if (field === 'scheduleOn' && course.scheduleOff && iso > course.scheduleOff) {
          return { ok: false, message: '上架日期不可晚於下架日期。' };
        }
        if (field === 'scheduleOff' && course.scheduleOn && iso < course.scheduleOn) {
          return { ok: false, message: '下架日期不可早於上架日期。' };
        }
        return { ok: true, value: iso };
      }

      case 'canRepeat':
        return { ok: true, value: !!raw };
    }
  }

  /**
   * Persist a single edited field. The list query omits the n-n pkid lists, so we re-read the full
   * course first and overlay only the edited field — updating from the bare list row would blank the
   * course's certification / job-category assignments (update replaces them delete-then-reinsert).
   */
  private persist(course: Course, field: EditableField, value: string | number | boolean): void {
    this.savingEdit.set(true);

    this.service
      .getByPkid(course.pkid)
      .pipe(switchMap((full) => this.service.update({ ...this.toRequest(full), [field]: value })))
      .subscribe({
        next: (updated) => {
          this.courses.update((list) => list.map((c) => (c.pkid === updated.pkid ? updated : c)));
          this.savingEdit.set(false);
          this.editing.set(null);
          this.editError.set(null);
          this.messageService.add({ severity: 'success', summary: '成功', detail: '已更新。' });
        },
        error: () => {
          // Save failed: revert (the row model was never mutated) and surface the error.
          this.savingEdit.set(false);
          this.editing.set(null);
          this.editError.set(null);
          this.messageService.add({
            severity: 'error',
            summary: '錯誤',
            detail: '儲存失敗，已還原。',
          });
        },
      });
  }

  /** Full write DTO from an authoritative course read — every field, including both n-n lists. */
  private toRequest(course: Course): CourseRequest {
    return {
      pkid: course.pkid,
      title: course.title,
      officialTitle: course.officialTitle,
      courseId: course.courseId,
      prodCourseId: course.prodCourseId,
      friendlyUrl: course.friendlyUrl,
      displayOrder: course.displayOrder,
      partnerPkid: course.partnerPkid,
      courseGroupPkid: course.courseGroupPkid,
      publishStatusPkid: course.publishStatusPkid,
      scheduleOn: course.scheduleOn,
      scheduleOff: course.scheduleOff,
      hour: course.hour,
      listPrice: course.listPrice,
      learningCredit: course.learningCredit,
      material: course.material,
      objective: course.objective,
      target: course.target,
      prerequisites: course.prerequisites,
      outline: course.outline,
      towardCertOrExam: course.towardCertOrExam,
      note: course.note,
      otherInfo: course.otherInfo,
      canRepeat: course.canRepeat,
      certificationPkids: course.certificationPkids,
      jobCategoryPkids: course.jobCategoryPkids,
    };
  }
}
