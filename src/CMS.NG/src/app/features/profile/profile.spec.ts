import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { environment } from '@env';
import { AuthService } from '@core/services/auth.service';
import { Profile } from './profile';

const ROLE_CLAIM = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

/** Builds a fake (unsigned-payload) JWT carrying the given roles — enough for the client to read. */
function tokenWithRoles(roles: string[]): string {
  const payload = { [ROLE_CLAIM]: roles, UserName: 'Helen' };
  const base64url = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${base64url}.signature`;
}

describe('Profile', () => {
  let fixture: ComponentFixture<Profile>;
  let auth: AuthService;
  let httpMock: HttpTestingController;
  const profileUrl = `${environment.apiUrl}/Auth/profile`;

  /** Seeds a signed-in session, then creates the component so AuthService reads that session. */
  function signInAndCreate(roles: string[], userName = 'Helen'): void {
    sessionStorage.setItem(
      'cms.auth',
      JSON.stringify({ userId: 'helen', userName, accessToken: tokenWithRoles(roles) }),
    );
    fixture = TestBed.createComponent(Profile);
    auth = TestBed.inject(AuthService);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        MessageService,
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('shows the UserId read-only and pre-fills the editable UserName', () => {
    signInAndCreate(['Admin']);

    expect(el().querySelector('[data-testid="view-userId"]')!.textContent).toContain('helen');

    const userNameInput = el().querySelector('[data-testid="input-userName"]') as HTMLInputElement;
    expect(userNameInput).not.toBeNull();
    expect(userNameInput.value).toBe('Helen');
  });

  it('displays the roles read-only (no editable control for them)', () => {
    signInAndCreate(['Admin', 'User']);

    const rolesText = el().querySelector('[data-testid="view-roles"]')!.textContent!;
    expect(rolesText).toContain('Admin');
    expect(rolesText).toContain('User');

    // Roles + UserId are display-only: the only non-password text input is the UserName field
    // (the password inputs belong to the Change Password card).
    const textInputs = Array.from(el().querySelectorAll('input')).filter(
      (i) => i.getAttribute('type') !== 'password',
    );
    expect(textInputs.length).toBe(1);
    expect(textInputs[0].getAttribute('data-testid')).toBe('input-userName');
  });

  it('saves the trimmed UserName and refreshes the shell (auth signal + session storage)', () => {
    signInAndCreate(['Admin']);

    const input = el().querySelector('[data-testid="input-userName"]') as HTMLInputElement;
    input.value = '  Helen Chen  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    (el().querySelector('[data-testid="save-button"] button') as HTMLButtonElement).click();

    const req = httpMock.expectOne(profileUrl);
    expect(req.request.method).toBe('PUT');
    // Only UserName is sent — no UserId in the body.
    expect(req.request.body).toEqual({ userName: 'Helen Chen' });
    req.flush({ userId: 'helen', userName: 'Helen Chen' });

    // The app shell binds to auth.userName(); it now reflects the saved value.
    expect(auth.userName()).toBe('Helen Chen');
    // And session storage is refreshed so a reload keeps it.
    expect(JSON.parse(sessionStorage.getItem('cms.auth')!).userName).toBe('Helen Chen');
  });

  it('does not call the API when the UserName is blank/whitespace', () => {
    signInAndCreate(['Admin']);

    const input = el().querySelector('[data-testid="input-userName"]') as HTMLInputElement;
    input.value = '   ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    (el().querySelector('[data-testid="save-button"] button') as HTMLButtonElement).click();

    // afterEach's httpMock.verify() also guards this, but assert explicitly.
    httpMock.expectNone(profileUrl);
    expect(el().querySelector('[data-testid="input-userName"]')!.classList).toBeDefined();
  });

  // ---------- Change Password (client validation + POST) ----------

  const changePasswordUrl = `${environment.apiUrl}/Auth/change-password`;

  /** Sets a p-password field's inner <input> and dispatches input so the form control updates. */
  function setPassword(testid: string, value: string): void {
    const input = el().querySelector(`[data-testid="${testid}"] input`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function fillPasswordForm(current: string, next: string, confirm: string): void {
    setPassword('input-currentPassword', current);
    setPassword('input-newPassword', next);
    setPassword('input-confirmNewPassword', confirm);
    fixture.detectChanges();
  }

  function clickChangePassword(): void {
    (
      el().querySelector('[data-testid="change-password-button"] button') as HTMLButtonElement
    ).click();
  }

  it('does not POST when the new password fails complexity (too short)', () => {
    signInAndCreate(['Admin']);

    fillPasswordForm('secret', 'Aa1!', 'Aa1!'); // all classes but < 8 chars
    clickChangePassword();

    httpMock.expectNone(changePasswordUrl);
    expect(el().querySelector('[data-testid="error-complexity"]')).not.toBeNull();
  });

  it('does not POST when the new password fails complexity (fewer than 3 classes)', () => {
    signInAndCreate(['Admin']);

    fillPasswordForm('secret', 'alllowercase', 'alllowercase'); // ≥ 8 but only 1 class
    clickChangePassword();

    httpMock.expectNone(changePasswordUrl);
    expect(el().querySelector('[data-testid="error-complexity"]')).not.toBeNull();
  });

  it('does not POST when the new password and confirmation do not match', () => {
    signInAndCreate(['Admin']);

    fillPasswordForm('secret', 'NewPass1!', 'NewPass2!');
    clickChangePassword();

    httpMock.expectNone(changePasswordUrl);
    expect(el().querySelector('[data-testid="error-mismatch"]')).not.toBeNull();
  });

  it('does not POST when the current password is blank', () => {
    signInAndCreate(['Admin']);

    fillPasswordForm('', 'NewPass1!', 'NewPass1!');
    clickChangePassword();

    httpMock.expectNone(changePasswordUrl);
    expect(httpMock.match(changePasswordUrl).length).toBe(0);
  });

  it('POSTs the three plaintext fields when the form is valid, and never a hash', () => {
    signInAndCreate(['Admin']);

    fillPasswordForm('secret', 'NewPass1!', 'NewPass1!');
    clickChangePassword();

    const req = httpMock.expectOne(changePasswordUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      currentPassword: 'secret',
      newPassword: 'NewPass1!',
      confirmNewPassword: 'NewPass1!',
    });
    // Nothing hash-like is ever sent from the client.
    expect(JSON.stringify(req.request.body)).not.toContain('Hash');
    req.flush(null);
  });
});
