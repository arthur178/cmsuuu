import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { environment } from '@env';
import { RowAuditEntry } from '@core/models/row-audit.model';
import { RowAuditService } from './row-audit.service';

describe('RowAuditService', () => {
  let service: RowAuditService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), RowAuditService],
    });
    service = TestBed.inject(RowAuditService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('GETs a record history filtered by tableName and pkid', () => {
    const rows: RowAuditEntry[] = [
      { dateTime: '2026-06-04T14:30:00', userName: 'alice', actionType: 'Update', actionDesc: 'Title' },
    ];

    let received: RowAuditEntry[] | undefined;
    service.getForRecord('Course', 123).subscribe((r) => (received = r));

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/rowaudit` &&
        r.params.get('tableName') === 'Course' &&
        r.params.get('pkid') === '123',
    );
    expect(req.request.method).toBe('GET');

    req.flush(rows);
    expect(received).toEqual(rows);
  });
});
