import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '@env';
import {
  ChangePasswordRequest,
  LoginRequest,
  ProfileResponse,
  UserProfile,
} from '@core/models/auth.model';

/** Session-storage key holding the JSON-serialised {@link UserProfile}. */
const STORAGE_KEY = 'cms.auth';

/**
 * JWT claim type carrying roles. JwtTokenService issues one claim per role under ClaimTypes.Role,
 * which serialises to this URI in the token payload.
 */
const ROLE_CLAIM = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

/** Reads and parses the stored profile, tolerating an empty or corrupt entry. */
function readStoredProfile(): UserProfile | null {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

/** Decodes the roles carried in a JWT's payload without any network call. */
function rolesFromToken(token: string | undefined): string[] {
  if (!token) return [];
  const payload = token.split('.')[1];
  if (!payload) return [];
  try {
    // JWT uses base64url; normalise to base64 before decoding.
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const claim = (JSON.parse(json) as Record<string, unknown>)[ROLE_CLAIM];
    // A single role serialises to a string; multiple roles to an array.
    if (Array.isArray(claim)) return claim.map(String);
    if (typeof claim === 'string') return [claim];
    return [];
  } catch {
    return [];
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/Auth`;

  // Reactive mirror of session storage, seeded on construction so a page reload keeps the session.
  private readonly _profile = signal<UserProfile | null>(readStoredProfile());

  readonly profile = this._profile.asReadonly();
  readonly userName = computed(() => this._profile()?.userName ?? '');
  readonly isAuthenticated = computed(() => !!this._profile()?.accessToken);
  readonly roles = computed(() => rolesFromToken(this._profile()?.accessToken));

  /** The access token, or null when signed out. Read straight from storage — the interceptor source. */
  get token(): string | null {
    return this._profile()?.accessToken ?? null;
  }

  hasRole(role: string): boolean {
    return this.roles().includes(role);
  }

  /** Authenticate and persist the returned profile to session storage on success. */
  login(request: LoginRequest): Observable<UserProfile> {
    return this.http
      .post<UserProfile>(`${this.baseUrl}/login`, request)
      .pipe(tap((profile) => this.store(profile)));
  }

  /**
   * Update the signed-in user's own UserName. The backend keys the change off the JWT, so only the
   * current user is affected. On success the stored profile (session storage + the reactive signal
   * the app shell binds to) is refreshed with the saved name; the access token is kept as-is.
   */
  updateUserName(userName: string): Observable<ProfileResponse> {
    return this.http.put<ProfileResponse>(`${this.baseUrl}/profile`, { userName }).pipe(
      tap((response) => {
        const current = this._profile();
        if (current) this.store({ ...current, userName: response.userName });
      }),
    );
  }

  /**
   * Change the signed-in user's own password. The backend keys the change off the JWT and verifies
   * the current password before applying it; a bad current password, weak new password, or mismatch
   * comes back as a 400 with a message to surface. No password or hash crosses the wire in the
   * response, and the session/token is left untouched on success (a 204).
   */
  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/change-password`, request);
  }

  /** Clear the stored session. Idempotent — safe to call when already signed out. */
  logout(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    this._profile.set(null);
  }

  private store(profile: UserProfile): void {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    this._profile.set(profile);
  }
}
