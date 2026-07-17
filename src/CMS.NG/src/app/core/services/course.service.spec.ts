import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import { Course, CourseQuery, CourseRequest } from '@core/models/course.model';
import { CourseService } from './course.service';

describe('CourseService', () => {
  let service: CourseService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/courses`;

  const azure: Course = {
    pkid: 1,
    title: 'Azure 系統管理',
    officialTitle: null,
    courseId: 'AZ-104',
    prodCourseId: 'P-AZ-104',
    friendlyUrl: 'az-104',
    displayOrder: 1,
    partnerPkid: 1,
    courseGroupPkid: 3,
    publishStatusPkid: 2,
    scheduleOn: '2026-07-14',
    scheduleOff: '2036-07-14',
    hour: 21,
    listPrice: 18000,
    learningCredit: 3.5,
    material: null,
    objective: null,
    target: null,
    prerequisites: null,
    outline: null,
    towardCertOrExam: null,
    note: null,
    otherInfo: null,
    canRepeat: true,
    partner: { pkid: 1, name: 'Microsoft微軟', nameOnCourseDetailPage: 'Microsoft' },
    courseGroup: { pkid: 3, description: '雲端運算' },
    publishStatus: { pkid: 2, description: '上架中' },
    certificationPkids: [11],
    certificationNames: ['Microsoft微軟 — Azure Administrator'],
    jobCategoryPkids: [3],
    jobCategoryNames: ['系統管理'],
    faqCount: 0,
    relatedLinkCount: 0,
    hotCourseCount: 0,
    recommCount: 0,
    certificationCount: 1,
    jobCategoryCount: 1,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CourseService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CourseService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getAll() GETs /api/courses', () => {
    let result: Course[] | undefined;
    service.getAll().subscribe((courses) => (result = courses));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush([azure]);

    expect(result?.[0].partner?.name).toBe('Microsoft微軟');
  });

  it('query() POSTs the filter to /api/courses/query', () => {
    const query: CourseQuery = {
      keyword: 'azure',
      partnerPkid: 1,
      courseGroupPkid: null,
      publishStatusPkid: 2,
      scheduleOnFrom: '2026-01-01',
      scheduleOnTo: null,
      scheduleOffFrom: null,
      scheduleOffTo: null,
      canRepeat: true,
    };
    service.query(query).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    expect(req.request.body.scheduleOnFrom).toBe('2026-01-01');
    req.flush([azure]);
  });

  it('getByPkid() GETs /api/courses/{pkid}', () => {
    let result: Course | undefined;
    service.getByPkid(1).subscribe((course) => (result = course));

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('GET');
    req.flush(azure);

    expect(result?.certificationPkids).toEqual([11]);
  });

  it('create() POSTs the request to /api/courses', () => {
    const request: CourseRequest = {
      pkid: 0,
      title: 'Azure 系統管理',
      officialTitle: null,
      courseId: 'AZ-104',
      prodCourseId: 'P-AZ-104',
      friendlyUrl: 'az-104',
      displayOrder: 1,
      partnerPkid: 1,
      courseGroupPkid: null,
      publishStatusPkid: 2,
      scheduleOn: '2026-07-14',
      scheduleOff: '2036-07-14',
      hour: 21,
      listPrice: 18000,
      learningCredit: 3.5,
      material: null,
      objective: null,
      target: null,
      prerequisites: null,
      outline: null,
      towardCertOrExam: null,
      note: null,
      otherInfo: null,
      canRepeat: true,
      certificationPkids: [11],
      jobCategoryPkids: [3],
    };
    service.create(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...azure, pkid: 5 });
  });

  it('update() PUTs to /api/courses with the pkid in the body (no route param)', () => {
    service.update({ ...(azure as unknown as CourseRequest), pkid: 1 }).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(1);
    req.flush(azure);
  });

  it('delete() DELETEs /api/courses/{pkid}', () => {
    service.delete(5).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/5`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
