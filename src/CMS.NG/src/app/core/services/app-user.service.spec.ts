import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import { AppUser, AppUserQuery, AppUserRequest } from '@core/models/app-user.model';
import { AppUserService } from './app-user.service';

describe('AppUserService', () => {
  let service: AppUserService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/appusers`;

  const helen: AppUser = {
    pkid: 1,
    userId: 'helen',
    userName: 'Helen',
    isActive: true,
    passwordUpdatedTime: null,
    roleCount: 2,
    roles: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AppUserService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AppUserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getAll() GETs /api/appusers', () => {
    let result: AppUser[] | undefined;
    service.getAll().subscribe((users) => (result = users));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush([helen]);

    expect(result?.length).toBe(1);
    expect(result?.[0].userId).toBe('helen');
  });

  it('query() POSTs the filter to /api/appusers/query', () => {
    const query: AppUserQuery = { keyword: 'helen', isActive: true, rolePkid: 1 };
    let result: AppUser[] | undefined;
    service.query(query).subscribe((users) => (result = users));

    const req = httpMock.expectOne(`${baseUrl}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    req.flush([helen]);

    expect(result?.length).toBe(1);
  });

  it('getByPkid() GETs /api/appusers/{pkid}', () => {
    let result: AppUser | undefined;
    service.getByPkid(1).subscribe((user) => (result = user));

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('GET');
    req.flush(helen);

    expect(result?.pkid).toBe(1);
  });

  it('create() POSTs the request to /api/appusers (no password field)', () => {
    const request: AppUserRequest = {
      pkid: 0,
      userId: 'newbie',
      userName: 'New Bie',
      isActive: true,
      rolePkids: [5, 6],
    };
    service.create(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    expect('password' in req.request.body).toBeFalse();
    expect('passwordHash' in req.request.body).toBeFalse();
    req.flush({ ...helen, pkid: 3 });
  });

  it('update() PUTs to /api/appusers with the pkid in the body (no route param)', () => {
    const request: AppUserRequest = {
      pkid: 1,
      userId: 'helen',
      userName: 'Helen',
      isActive: false,
      rolePkids: [5],
    };
    service.update(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(1);
    req.flush(helen);
  });

  it('delete() DELETEs /api/appusers/{pkid}', () => {
    service.delete(1).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('resetPassword() POSTs to /api/appusers/{pkid}/reset-password', () => {
    service.resetPassword(1).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/1/reset-password`);
    expect(req.request.method).toBe('POST');
    req.flush(null);
  });
});
