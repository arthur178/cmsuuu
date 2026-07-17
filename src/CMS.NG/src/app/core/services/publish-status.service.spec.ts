import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import {
  PublishStatus,
  PublishStatusQuery,
  PublishStatusRequest,
} from '@core/models/publish-status.model';
import { PublishStatusService } from './publish-status.service';

describe('PublishStatusService', () => {
  let service: PublishStatusService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/publishstatuses`;

  const published: PublishStatus = {
    pkid: 2,
    description: '已發布',
    isDraft: false,
    isPublished: true,
    isDiscontinued: false,
    courseCount: 12,
    promotionCount: 3,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PublishStatusService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PublishStatusService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getAll() GETs /api/publishstatuses', () => {
    let result: PublishStatus[] | undefined;
    service.getAll().subscribe((statuses) => (result = statuses));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush([published]);

    expect(result?.length).toBe(1);
    expect(result?.[0].description).toBe('已發布');
  });

  it('query() POSTs the filter to /api/publishstatuses/query', () => {
    const query: PublishStatusQuery = {
      keyword: '發布',
      isDraft: null,
      isPublished: true,
      isDiscontinued: null,
    };
    let result: PublishStatus[] | undefined;
    service.query(query).subscribe((statuses) => (result = statuses));

    const req = httpMock.expectOne(`${baseUrl}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    req.flush([published]);

    expect(result?.length).toBe(1);
  });

  it('getByPkid() GETs /api/publishstatuses/{pkid}', () => {
    let result: PublishStatus | undefined;
    service.getByPkid(2).subscribe((status) => (result = status));

    const req = httpMock.expectOne(`${baseUrl}/2`);
    expect(req.request.method).toBe('GET');
    req.flush(published);

    expect(result?.pkid).toBe(2);
  });

  it('create() POSTs the request — including the caller-supplied pkid — to /api/publishstatuses', () => {
    const request: PublishStatusRequest = {
      pkid: 9,
      description: '已下架',
      isDraft: false,
      isPublished: false,
      isDiscontinued: true,
    };
    service.create(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    expect(req.request.body.pkid).toBe(9);
    req.flush({ ...published, pkid: 9 });
  });

  it('update() PUTs to /api/publishstatuses with the pkid in the body (no route param)', () => {
    const request: PublishStatusRequest = {
      pkid: 2,
      description: '已發布',
      isDraft: false,
      isPublished: true,
      isDiscontinued: false,
    };
    service.update(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(2);
    req.flush(published);
  });

  it('delete() DELETEs /api/publishstatuses/{pkid}', () => {
    service.delete(9).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/9`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
