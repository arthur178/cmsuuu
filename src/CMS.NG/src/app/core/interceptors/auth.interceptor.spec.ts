import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { authErrorInterceptor, authTokenInterceptor } from './auth.interceptor';

const TOKEN = 'header.payload.signature';

function storeToken(token: string): void {
  sessionStorage.setItem('cms.auth', JSON.stringify({ userId: 'helen', userName: 'Helen', accessToken: token }));
}

describe('authTokenInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('attaches the Bearer header when a token is in session storage', () => {
    storeToken(TOKEN);

    http.get('/api/approles').subscribe();

    const req = httpMock.expectOne('/api/approles');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    req.flush([]);
  });

  it('leaves the request untouched when there is no token', () => {
    http.get('/api/approles').subscribe();

    const req = httpMock.expectOne('/api/approles');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush([]);
  });
});

describe('authErrorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('clears session storage and redirects to /login on a 401 during an authenticated session', () => {
    storeToken(TOKEN);

    let errored = false;
    http.get('/api/approles').subscribe({ error: () => (errored = true) });

    httpMock.expectOne('/api/approles').flush('nope', { status: 401, statusText: 'Unauthorized' });

    expect(errored).toBeTrue();
    expect(sessionStorage.getItem('cms.auth')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('does not redirect on a 401 when there is no active session (a failed login attempt)', () => {
    let errored = false;
    http.post('/api/Auth/login', {}).subscribe({ error: () => (errored = true) });

    httpMock.expectOne('/api/Auth/login').flush('bad', { status: 401, statusText: 'Unauthorized' });

    expect(errored).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('passes non-401 errors through without redirecting', () => {
    storeToken(TOKEN);

    let status: number | undefined;
    http.get('/api/approles').subscribe({ error: (e) => (status = e.status) });

    httpMock.expectOne('/api/approles').flush('boom', { status: 500, statusText: 'Server Error' });

    expect(status).toBe(500);
    expect(router.navigate).not.toHaveBeenCalled();
    // The session survives a non-auth error.
    expect(sessionStorage.getItem('cms.auth')).not.toBeNull();
  });
});
