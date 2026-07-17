import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { TagModule } from 'primeng/tag';
import { MessageService } from 'primeng/api';

import { AuthService } from '@core/services/auth.service';
import {
  PASSWORD_COMPLEXITY_MESSAGE,
  meetsPasswordComplexity,
} from '@core/utils/password.util';

/**
 * "My Profile" page for the signed-in user. UserId and roles are read-only and sourced from the
 * current session (no extra API call); only UserName is editable. Saving PUTs to the profile
 * endpoint, which keys the update off the JWT — the user can only rename their own account.
 *
 * A separate Change Password card posts to the change-password endpoint (also keyed off the JWT). It
 * validates the new password's complexity and the confirm match inline before posting; the backend
 * re-checks everything and additionally verifies the current password.
 */
@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, PasswordModule, TagModule],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly messageService = inject(MessageService);

  protected readonly complexityMessage = PASSWORD_COMPLEXITY_MESSAGE;

  protected readonly saving = signal(false);
  protected readonly changingPassword = signal(false);

  // Read-only identity, straight from the signed-in session.
  protected readonly userId = computed(() => this.auth.profile()?.userId ?? '');
  protected readonly roles = this.auth.roles;

  protected readonly form = this.fb.nonNullable.group({
    userName: ['', [Validators.required, Validators.maxLength(200)]],
  });

  protected readonly passwordForm = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, complexityValidator]],
      confirmNewPassword: ['', [Validators.required]],
    },
    { validators: [matchValidator] },
  );

  ngOnInit(): void {
    this.form.controls.userName.setValue(this.auth.userName());
  }

  protected save(): void {
    const userName = this.form.getRawValue().userName.trim();
    // Required + non-empty after trimming (Validators.required alone would accept whitespace).
    if (this.form.invalid || !userName) {
      this.form.controls.userName.setErrors({ required: true });
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.auth.updateUserName(userName).subscribe({
      next: () => {
        this.saving.set(false);
        // Reflect the trimmed value the server stored.
        this.form.controls.userName.setValue(userName);
        this.messageService.add({ severity: 'success', summary: '成功', detail: '個人資料已更新。' });
      },
      error: () => {
        this.saving.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '更新個人資料失敗。' });
      },
    });
  }

  protected changePasswordSubmit(): void {
    // Client-side gate: complexity + confirm match are enforced here so a doomed request never posts.
    // The backend re-checks all of this and additionally verifies the current password.
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.changingPassword.set(true);
    this.auth.changePassword(this.passwordForm.getRawValue()).subscribe({
      next: () => {
        this.changingPassword.set(false);
        this.passwordForm.reset();
        this.messageService.add({ severity: 'success', summary: '成功', detail: '密碼已變更。' });
      },
      error: (err: HttpErrorResponse) => {
        this.changingPassword.set(false);
        // Surface the backend's bilingual message (wrong current password / complexity / mismatch).
        const detail = typeof err.error === 'string' && err.error ? err.error : '變更密碼失敗。';
        this.messageService.add({ severity: 'error', summary: '錯誤', detail });
      },
    });
  }

  protected get invalid(): boolean {
    const c = this.form.controls.userName;
    return c.invalid && (c.touched || c.dirty);
  }

  /** True when the new-password field should show the complexity error. */
  protected get newPasswordInvalid(): boolean {
    const c = this.passwordForm.controls.newPassword;
    return c.hasError('complexity') && (c.touched || c.dirty);
  }

  /** True when the confirm field should show the mismatch error. */
  protected get confirmMismatch(): boolean {
    const c = this.passwordForm.controls.confirmNewPassword;
    return this.passwordForm.hasError('mismatch') && (c.touched || c.dirty);
  }
}

/** Validator: the new password must meet the shared complexity policy. */
function complexityValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;
  if (!value) return null; // `required` owns the empty case.
  return meetsPasswordComplexity(value) ? null : { complexity: true };
}

/** Group validator: new password and its confirmation must match. */
function matchValidator(group: AbstractControl): ValidationErrors | null {
  const next = group.get('newPassword')?.value as string;
  const confirm = group.get('confirmNewPassword')?.value as string;
  if (!next || !confirm) return null; // `required` owns the empty cases.
  return next === confirm ? null : { mismatch: true };
}
