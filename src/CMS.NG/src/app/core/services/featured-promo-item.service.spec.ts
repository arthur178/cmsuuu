import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@env';
import {
  FeaturedPromoItem,
  FeaturedPromoItemQuery,
  FeaturedPromoItemRequest,
} from '@core/models/featured-promo-item.model';
import { FeaturedPromoItemService } from './featured-promo-item.service';

describe('FeaturedPromoItemService', () => {
  let service: FeaturedPromoItemService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/featuredpromoitems`;

  const item: FeaturedPromoItem = {
    pkid: 1,
    scheduleOn: '2026-03-16',
    trainingCenterPkid: 1,
    slot: 1,
    promotionPkid: 10,
    topic: 'n8n自動化三部曲',
    description: '從自動化新手到企業級AI架構師學習路徑',
    promotion: { pkid: 10, promoCode: '20251215_n8n' },
    trainingCenter: { pkid: 1, name: '台北' },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FeaturedPromoItemService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FeaturedPromoItemService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getAll() GETs /api/featuredpromoitems', () => {
    let result: FeaturedPromoItem[] | undefined;
    service.getAll().subscribe((items) => (result = items));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush([item]);

    expect(result?.[0].promotion?.promoCode).toBe('20251215_n8n');
  });

  it('query() POSTs the training-centre + week filter to /query', () => {
    const query: FeaturedPromoItemQuery = { trainingCenterPkid: 1, weekStart: '2026-03-16' };
    service.query(query).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(query);
    expect(req.request.body.weekStart).toBe('2026-03-16');
    req.flush([item]);
  });

  it('getByPkid() GETs /api/featuredpromoitems/{pkid}', () => {
    service.getByPkid(1).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/1`);
    expect(req.request.method).toBe('GET');
    req.flush(item);
  });

  it('create() POSTs the request to /api/featuredpromoitems', () => {
    const request: FeaturedPromoItemRequest = {
      pkid: 0,
      scheduleOn: '2026-03-16',
      trainingCenterPkid: 1,
      slot: 1,
      promotionPkid: 10,
      topic: 'n8n自動化三部曲',
      description: '從自動化新手到企業級AI架構師學習路徑',
    };
    service.create(request).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...item, pkid: 5 });
  });

  it('update() PUTs to /api/featuredpromoitems with the pkid in the body (no route param)', () => {
    service.update({ ...(item as unknown as FeaturedPromoItemRequest), pkid: 1 }).subscribe();

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(1);
    req.flush(item);
  });

  it('delete() DELETEs /api/featuredpromoitems/{pkid}', () => {
    service.delete(5).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/5`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('move() POSTs to /{pkid}/move with the direction query param', () => {
    service.move(7, 'down').subscribe();

    const req = httpMock.expectOne((r) => r.url === `${baseUrl}/7/move`);
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('direction')).toBe('down');
    req.flush(null);
  });
});
