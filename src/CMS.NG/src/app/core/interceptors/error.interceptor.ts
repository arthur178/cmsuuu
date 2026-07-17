import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { MessageService } from 'primeng/api';

/** Fallback shown if a 500-class response arrives without a usable body message. */
const FALLBACK_MESSAGE = 'An unexpected error occurred.';

/**
 * Surfaces a friendly toast for any 500-class server error, using the safe message the backend puts
 * in the response body (`{ "message": "..." }`) — never a stack trace or SQL, because the backend
 * never sends those. The error is re-thrown so callers still run their own cleanup (e.g. clearing a
 * `saving` flag). Non-5xx errors — 401, 403, 400/validation — pass straight through untouched, so
 * the auth interceptor still redirects on 401 and forms still surface their own validation messages.
 */
export const serverErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const messageService = inject(MessageService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status >= 500) {
        const detail =
          (typeof error.error?.message === 'string' && error.error.message) || FALLBACK_MESSAGE;
        messageService.add({ severity: 'error', summary: '錯誤 Error', detail });
      }
      return throwError(() => error);
    }),
  );
};
