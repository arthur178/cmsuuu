import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import { AppRole, AppRoleQuery, AppRoleRequest } from '@core/models/app-role.model';
import { AppRoleService } from './app-role.service';

describe('AppRoleService', () => {
  let service: AppRoleService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/approles`;

  const adminRole: AppRole = {
    pkid: 1,
    roleId: 'Admin',
    roleName: 'Administrator',
    permissionLevel: 1,
    description: '系統管理員',
    userCount: 3,
    users: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AppRoleService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AppRoleService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getAll() GETs /api/approles', () => {
    let result: AppRole[] | undefined;
    service.getAll().subscribe((roles) => (result = roles));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush([adminRole]);

    expect(result?.length).toBe(1);
    expect(result?.[0].roleId).toBe('Admin');
  });

  it('query() POSTs the filter to /api/approles/query', () => {
    const query: AppRoleQuery = { keyword: 'admin', permissionLevelFrom: 1, permissionLevelTo: 50 };
    let result: AppRole[] | undefined;
    service.query(query).subscribe((roles) => (result = roles));

    const req = httpMock.expectOne(`${baseUrl}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    req.flush([adminRole]);

    expect(result?.length).toBe(1);
  });

  it('getByPkid() GETs /api/approles/{pkid}', () => {
    let result: AppRole | undefined;
    service.getByPkid(1).subscribe((role) => (result = role));

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('GET');
    req.flush(adminRole);

    expect(result?.pkid).toBe(1);
  });

  it('create() POSTs the request to /api/approles', () => {
    const request: AppRoleRequest = {
      pkid: 0,
      roleId: 'Editor',
      roleName: 'Editor',
      permissionLevel: 50,
      description: '編輯者',
      userPkids: [7, 8],
    };
    service.create(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...adminRole, pkid: 3 });
  });

  it('update() PUTs to /api/approles with the pkid in the body (no route param)', () => {
    const request: AppRoleRequest = {
      pkid: 1,
      roleId: 'Admin',
      roleName: 'Administrator',
      permissionLevel: 2,
      description: '系統管理員',
      userPkids: [7],
    };
    service.update(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(1);
    req.flush(adminRole);
  });

  it('delete() DELETEs /api/approles/{pkid}', () => {
    service.delete(1).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
