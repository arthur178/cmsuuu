/** Credentials posted to POST /api/Auth/login. */
export interface LoginRequest {
  userId: string;
  password: string;
}

/**
 * Signed-in profile returned by the login endpoint and persisted in session storage.
 * Mirrors CMS.API LoginResponse.
 */
export interface UserProfile {
  userId: string;
  userName: string;
  accessToken: string;
}

/** Body of PUT /api/Auth/profile — only the editable UserName; UserId comes from the token. */
export interface UpdateProfileRequest {
  userName: string;
}

/** Returned by PUT /api/Auth/profile after a successful update. Mirrors CMS.API ProfileResponse. */
export interface ProfileResponse {
  userId: string;
  userName: string;
}

/**
 * Body of POST /api/Auth/change-password. Only plaintext passwords the user typed — the UserId comes
 * from the token and hashing happens server-side. Mirrors CMS.API ChangePasswordRequest.
 */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}
