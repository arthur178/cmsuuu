import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { authErrorInterceptor } from './auth.interceptor';
import { serverErrorInterceptor } from './error.interceptor';

const TOKEN = 'header.payload.signature';

function storeToken(token: string): void {
  sessionStorage.setItem('cms.auth', JSON.stringify({ userId: 'helen', userName: 'Helen', accessToken: token }));
}

describe('serverErrorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let messageService: MessageService;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        // Registered alongside authErrorInterceptor so the two behaviours are tested together.
        provideHttpClient(withInterceptors([authErrorInterceptor, serverErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        MessageService,
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    messageService = TestBed.inject(MessageService);
    router = TestBed.inject(Router);
    spyOn(messageService, 'add');
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('surfaces a friendly toast using the safe body message on a 500, and still errors', () => {
    storeToken(TOKEN);

    let errored = false;
    http.get('/api/approles').subscribe({ error: () => (errored = true) });

    httpMock
      .expectOne('/api/approles')
      .flush({ message: 'An unexpected error occurred.' }, { status: 500, statusText: 'Server Error' });

    expect(messageService.add).toHaveBeenCalledWith(
      jasmine.objectContaining({ severity: 'error', detail: 'An unexpected error occurred.' }),
    );
    // The error is re-thrown so components still run their own cleanup, and the session survives.
    expect(errored).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('cms.auth')).not.toBeNull();
  });

  it('falls back to a generic message when a 5xx body carries none', () => {
    storeToken(TOKEN);

    http.get('/api/approles').subscribe({ error: () => {} });

    httpMock.expectOne('/api/approles').flush('', { status: 503, statusText: 'Service Unavailable' });

    expect(messageService.add).toHaveBeenCalledWith(
      jasmine.objectContaining({ severity: 'error', detail: 'An unexpected error occurred.' }),
    );
  });

  it('does not toast on a 401 — it still clears the session and redirects to Login', () => {
    storeToken(TOKEN);

    http.get('/api/approles').subscribe({ error: () => {} });

    httpMock.expectOne('/api/approles').flush('nope', { status: 401, statusText: 'Unauthorized' });

    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(sessionStorage.getItem('cms.auth')).toBeNull();
    expect(messageService.add).not.toHaveBeenCalled();
  });

  it('does not toast on a 400 validation error — it passes through to the caller', () => {
    storeToken(TOKEN);

    let status: number | undefined;
    http.post('/api/approles', {}).subscribe({ error: (e) => (status = e.status) });

    httpMock
      .expectOne('/api/approles')
      .flush({ message: '角色代碼已存在。' }, { status: 400, statusText: 'Bad Request' });

    expect(status).toBe(400);
    expect(messageService.add).not.toHaveBeenCalled();
  });
});
