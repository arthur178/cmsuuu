import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { environment } from '@env';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let httpMock: HttpTestingController;
  let router: Router;
  const loginUrl = `${environment.apiUrl}/Auth/login`;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  function component() {
    return fixture.componentInstance as unknown as {
      form: { setValue: (v: { userId: string; password: string }) => void };
      submit: () => void;
      errorMessage: () => string | null;
    };
  }

  it('does not call the API when the form is empty (required fields)', () => {
    component().submit();
    httpMock.expectNone(loginUrl);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('posts credentials, stores the profile, and navigates home on success', () => {
    const c = component();
    c.form.setValue({ userId: 'helen', password: 'secret' });
    c.submit();

    const req = httpMock.expectOne(loginUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'helen', password: 'secret' });
    req.flush({ userId: 'helen', userName: 'Helen', accessToken: 'header.payload.sig' });

    expect(sessionStorage.getItem('cms.auth')).not.toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('shows a generic error and does not navigate on a 401', () => {
    const c = component();
    c.form.setValue({ userId: 'helen', password: 'wrong' });
    c.submit();

    httpMock.expectOne(loginUrl).flush('invalid credentials', { status: 401, statusText: 'Unauthorized' });

    expect(c.errorMessage()).toBeTruthy();
    expect(sessionStorage.getItem('cms.auth')).toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
