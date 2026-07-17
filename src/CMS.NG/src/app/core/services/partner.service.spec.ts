import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import { Partner, PartnerQuery, PartnerRequest } from '@core/models/partner.model';
import { PartnerService } from './partner.service';

describe('PartnerService', () => {
  let service: PartnerService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/partners`;

  const microsoft: Partner = {
    pkid: 1,
    name: 'Microsoft',
    appKey: 'MS',
    nameOnPartnerMenu: 'Microsoft 課程',
    nameOnCourseDetailPage: 'Microsoft',
    displayOrder: 1,
    imageFilename: 'ms.png',
    courseCount: 40,
    certificationCount: 6,
    courseGroupCount: 3,
    promotionCount: 2,
    seminarCount: 1,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PartnerService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PartnerService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getAll() GETs /api/partners', () => {
    let result: Partner[] | undefined;
    service.getAll().subscribe((partners) => (result = partners));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush([microsoft]);

    expect(result?.length).toBe(1);
    expect(result?.[0].name).toBe('Microsoft');
  });

  it('query() POSTs the filter to /api/partners/query', () => {
    const query: PartnerQuery = { keyword: 'micro' };
    let result: Partner[] | undefined;
    service.query(query).subscribe((partners) => (result = partners));

    const req = httpMock.expectOne(`${baseUrl}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    req.flush([microsoft]);

    expect(result?.length).toBe(1);
  });

  it('getByPkid() GETs /api/partners/{pkid}', () => {
    let result: Partner | undefined;
    service.getByPkid(1).subscribe((partner) => (result = partner));

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('GET');
    req.flush(microsoft);

    expect(result?.pkid).toBe(1);
  });

  it('create() POSTs the request to /api/partners', () => {
    const request: PartnerRequest = {
      pkid: 0,
      name: 'Red Hat',
      appKey: 'RH',
      nameOnPartnerMenu: 'Red Hat 課程',
      nameOnCourseDetailPage: 'Red Hat',
      displayOrder: 5,
      imageFilename: null,
    };
    service.create(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...microsoft, pkid: 7 });
  });

  it('update() PUTs to /api/partners with the pkid in the body (no route param)', () => {
    const request: PartnerRequest = {
      pkid: 1,
      name: 'Microsoft',
      appKey: 'MS',
      nameOnPartnerMenu: 'Microsoft 課程',
      nameOnCourseDetailPage: 'Microsoft',
      displayOrder: 1,
      imageFilename: 'ms.png',
    };
    service.update(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(1);
    req.flush(microsoft);
  });

  it('delete() DELETEs /api/partners/{pkid}', () => {
    service.delete(7).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/7`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
