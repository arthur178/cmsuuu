import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import { AuthService } from './auth.service';

const ROLE_CLAIM = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

function tokenWithRoles(roles: string[] | string): string {
  const payload = { [ROLE_CLAIM]: roles, UserName: 'Helen' };
  const base64url = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${base64url}.signature`;
}

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  const loginUrl = `${environment.apiUrl}/Auth/login`;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [AuthService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('login() POSTs credentials to /api/Auth/login and stores the profile in session storage', () => {
    const profile = { userId: 'helen', userName: 'Helen', accessToken: tokenWithRoles(['Admin']) };

    service.login({ userId: 'helen', password: 'secret' }).subscribe();

    const req = httpMock.expectOne(loginUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'helen', password: 'secret' });
    req.flush(profile);

    expect(JSON.parse(sessionStorage.getItem('cms.auth')!)).toEqual(profile);
    expect(service.isAuthenticated()).toBeTrue();
    expect(service.token).toBe(profile.accessToken);
    expect(service.userName()).toBe('Helen');
  });

  it('exposes the roles decoded from the token (array claim)', () => {
    service.login({ userId: 'helen', password: 'secret' }).subscribe();
    httpMock
      .expectOne(loginUrl)
      .flush({ userId: 'helen', userName: 'Helen', accessToken: tokenWithRoles(['Admin', 'User']) });

    expect(service.roles()).toEqual(['Admin', 'User']);
    expect(service.hasRole('Admin')).toBeTrue();
    expect(service.hasRole('Editor')).toBeFalse();
  });

  it('decodes a single (string) role claim', () => {
    service.login({ userId: 'u', password: 'p' }).subscribe();
    httpMock.expectOne(loginUrl).flush({ userId: 'u', userName: 'U', accessToken: tokenWithRoles('User') });

    expect(service.roles()).toEqual(['User']);
  });

  it('logout() clears session storage and the signed-in state', () => {
    service.login({ userId: 'helen', password: 'secret' }).subscribe();
    httpMock.expectOne(loginUrl).flush({ userId: 'helen', userName: 'Helen', accessToken: tokenWithRoles(['Admin']) });

    service.logout();

    expect(sessionStorage.getItem('cms.auth')).toBeNull();
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.token).toBeNull();
    expect(service.roles()).toEqual([]);
  });

  it('seeds its state from session storage on construction', () => {
    sessionStorage.setItem(
      'cms.auth',
      JSON.stringify({ userId: 'x', userName: 'X', accessToken: tokenWithRoles(['User']) }),
    );

    // A fresh injector picks up the stored session.
    const fresh = TestBed.runInInjectionContext(() => new AuthService());
    expect(fresh.isAuthenticated()).toBeTrue();
    expect(fresh.roles()).toEqual(['User']);
  });
});
