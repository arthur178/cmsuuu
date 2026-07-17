import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import {
  CourseGroup,
  CourseGroupQuery,
  CourseGroupRequest,
} from '@core/models/course-group.model';
import { CourseGroupService } from './course-group.service';

describe('CourseGroupService', () => {
  let service: CourseGroupService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/coursegroups`;

  const cloud: CourseGroup = {
    pkid: 1,
    description: '雲端運算',
    courseCount: 12,
    partnerCourseGroupCount: 2,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CourseGroupService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CourseGroupService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getAll() GETs /api/coursegroups', () => {
    let result: CourseGroup[] | undefined;
    service.getAll().subscribe((groups) => (result = groups));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush([cloud]);

    expect(result?.length).toBe(1);
    expect(result?.[0].description).toBe('雲端運算');
  });

  it('query() POSTs the filter to /api/coursegroups/query', () => {
    const query: CourseGroupQuery = { keyword: '雲端' };
    let result: CourseGroup[] | undefined;
    service.query(query).subscribe((groups) => (result = groups));

    const req = httpMock.expectOne(`${baseUrl}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    req.flush([cloud]);

    expect(result?.length).toBe(1);
  });

  it('getByPkid() GETs /api/coursegroups/{pkid}', () => {
    let result: CourseGroup | undefined;
    service.getByPkid(1).subscribe((group) => (result = group));

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('GET');
    req.flush(cloud);

    expect(result?.pkid).toBe(1);
  });

  it('create() POSTs the request to /api/coursegroups', () => {
    const request: CourseGroupRequest = { pkid: 0, description: '人工智慧' };
    service.create(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...cloud, pkid: 9, description: '人工智慧' });
  });

  it('update() PUTs to /api/coursegroups with the pkid in the body (no route param)', () => {
    const request: CourseGroupRequest = { pkid: 1, description: '雲端運算' };
    service.update(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(1);
    req.flush(cloud);
  });

  it('delete() DELETEs /api/coursegroups/{pkid}', () => {
    service.delete(9).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/9`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
