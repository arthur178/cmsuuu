import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { TextareaModule } from 'primeng/textarea';
import { SelectModule } from 'primeng/select';
import { MultiSelectModule } from 'primeng/multiselect';
import { DatePickerModule } from 'primeng/datepicker';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageService } from 'primeng/api';

import { CourseRequest } from '@core/models/course.model';
import { LookupItem } from '@core/models/lookup-item.model';
import { CourseService } from '@core/services/course.service';
import { LookupService } from '@core/services/lookup.service';
import { addYears, parseIso, toIso } from '@core/utils/date.util';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

type ControlName =
  | 'title'
  | 'courseId'
  | 'prodCourseId'
  | 'friendlyUrl'
  | 'displayOrder'
  | 'partnerPkid'
  | 'publishStatusPkid'
  | 'scheduleOn'
  | 'scheduleOff'
  | 'hour'
  | 'listPrice'
  | 'learningCredit';

@Component({
  selector: 'app-course-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    TextareaModule,
    SelectModule,
    MultiSelectModule,
    DatePickerModule,
    CheckboxModule,
    RowAuditBadge,
  ],
  templateUrl: './course-form.html',
  styleUrl: './course-form.scss',
})
export class CourseForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(CourseService);
  private readonly lookupService = inject(LookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly isEdit = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);

  protected readonly partnerOptions = signal<LookupItem[]>([]);
  protected readonly courseGroupOptions = signal<LookupItem[]>([]);
  protected readonly publishStatusOptions = signal<LookupItem[]>([]);
  protected readonly certificationOptions = signal<LookupItem[]>([]);
  protected readonly jobCategoryOptions = signal<LookupItem[]>([]);

  protected pkid = 0;

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    officialTitle: ['', [Validators.maxLength(300)]],
    courseId: ['', [Validators.required, Validators.maxLength(50)]],
    prodCourseId: ['', [Validators.required, Validators.maxLength(50)]],
    friendlyUrl: ['', [Validators.required, Validators.maxLength(100)]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],

    partnerPkid: [null as number | null, [Validators.required]],
    // Nullable FK — no required validator, and the control offers a clear (無) option.
    courseGroupPkid: [null as number | null],
    publishStatusPkid: [null as number | null, [Validators.required]],

    scheduleOn: [null as Date | null, [Validators.required]],
    scheduleOff: [null as Date | null, [Validators.required]],

    hour: [0, [Validators.required, Validators.min(0)]],
    listPrice: [0, [Validators.required, Validators.min(0)]],
    learningCredit: [0, [Validators.required, Validators.min(0)]],

    material: ['', [Validators.maxLength(500)]],
    objective: ['', [Validators.maxLength(4000)]],
    target: ['', [Validators.maxLength(500)]],
    prerequisites: ['', [Validators.maxLength(4000)]],
    outline: [''], // nvarchar(max)
    towardCertOrExam: [''], // nvarchar(max)
    note: ['', [Validators.maxLength(4000)]],
    otherInfo: ['', [Validators.maxLength(4000)]],

    canRepeat: [false],
    certificationPkids: [[] as number[]],
    jobCategoryPkids: [[] as number[]],
  });

  ngOnInit(): void {
    const pkidParam = this.route.snapshot.paramMap.get('pkid');
    this.pkid = Number(pkidParam ?? 0);
    this.isEdit.set(this.pkid > 0);

    // ScheduleOff defaults to ScheduleOn + 10 years. emitEvent: false so patching ScheduleOff does
    // not re-enter this subscription.
    this.form.controls.scheduleOn.valueChanges.subscribe((value) => {
      if (value instanceof Date) {
        this.form.controls.scheduleOff.setValue(addYears(value, 10), { emitEvent: false });
      }
    });

    this.loading.set(true);

    forkJoin({
      partners: this.lookupService.getPartners(),
      courseGroups: this.lookupService.getCourseGroups(),
      publishStatuses: this.lookupService.getPublishStatuses(),
      certifications: this.lookupService.getCertifications(),
      jobCategories: this.lookupService.getJobCategories(),
      course: this.isEdit() ? this.service.getByPkid(this.pkid) : of(null),
    }).subscribe({
      next: ({ partners, courseGroups, publishStatuses, certifications, jobCategories, course }) => {
        this.partnerOptions.set(partners);
        this.courseGroupOptions.set(courseGroups);
        this.publishStatusOptions.set(publishStatuses);
        this.certificationOptions.set(certifications);
        this.jobCategoryOptions.set(jobCategories);

        if (course) {
          this.form.patchValue({
            title: course.title,
            officialTitle: course.officialTitle ?? '',
            courseId: course.courseId,
            prodCourseId: course.prodCourseId,
            friendlyUrl: course.friendlyUrl,
            displayOrder: course.displayOrder,
            partnerPkid: course.partnerPkid,
            courseGroupPkid: course.courseGroupPkid,
            publishStatusPkid: course.publishStatusPkid,
            hour: course.hour,
            listPrice: course.listPrice,
            learningCredit: course.learningCredit,
            material: course.material ?? '',
            objective: course.objective ?? '',
            target: course.target ?? '',
            prerequisites: course.prerequisites ?? '',
            outline: course.outline ?? '',
            towardCertOrExam: course.towardCertOrExam ?? '',
            note: course.note ?? '',
            otherInfo: course.otherInfo ?? '',
            canRepeat: course.canRepeat,
            certificationPkids: course.certificationPkids,
            jobCategoryPkids: course.jobCategoryPkids,
          });

          // ScheduleOn is patched first (which fires the +10y default), then ScheduleOff overwrites
          // it with the stored value. Order matters.
          this.form.controls.scheduleOn.setValue(parseIso(course.scheduleOn), { emitEvent: false });
          this.form.controls.scheduleOff.setValue(parseIso(course.scheduleOff), {
            emitEvent: false,
          });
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

    const value = this.form.getRawValue();
    const request: CourseRequest = {
      pkid: this.pkid,
      title: value.title.trim(),
      officialTitle: value.officialTitle?.trim() || null,
      courseId: value.courseId.trim(),
      prodCourseId: value.prodCourseId.trim(),
      friendlyUrl: value.friendlyUrl.trim(),
      displayOrder: value.displayOrder,
      partnerPkid: value.partnerPkid!,
      courseGroupPkid: value.courseGroupPkid ?? null,
      publishStatusPkid: value.publishStatusPkid!,
      // Local-component ISO — toISOString() would shift these back a day at UTC+8.
      scheduleOn: toIso(value.scheduleOn),
      scheduleOff: toIso(value.scheduleOff),
      hour: value.hour,
      listPrice: value.listPrice,
      learningCredit: value.learningCredit,
      material: value.material?.trim() || null,
      objective: value.objective?.trim() || null,
      target: value.target?.trim() || null,
      prerequisites: value.prerequisites?.trim() || null,
      outline: value.outline?.trim() || null,
      towardCertOrExam: value.towardCertOrExam?.trim() || null,
      note: value.note?.trim() || null,
      otherInfo: value.otherInfo?.trim() || null,
      canRepeat: value.canRepeat,
      certificationPkids: value.certificationPkids ?? [],
      jobCategoryPkids: value.jobCategoryPkids ?? [],
    };

    this.saving.set(true);
    const request$ = this.isEdit() ? this.service.update(request) : this.service.create(request);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.messageService.add({
          severity: 'success',
          summary: '成功',
          detail: this.isEdit() ? '課程已更新。' : '課程已新增。',
        });
        this.router.navigate(['/courses']);
      },
      error: () => {
        this.saving.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '儲存課程失敗。' });
      },
    });
  }

  protected cancel(): void {
    this.router.navigate(['/courses']);
  }

  protected invalid(control: ControlName): boolean {
    const c = this.form.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }
}
