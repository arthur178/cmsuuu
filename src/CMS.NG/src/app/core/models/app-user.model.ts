import { AppRole } from './app-role.model';

/** Response model — mirrors CMS.API AppUser. PasswordHash is never exposed. */
export interface AppUser {
  pkid: number;
  userId: string;
  userName: string;
  isActive: boolean;
  passwordUpdatedTime: string | null;
  /** AppUserRole n-n count. */
  roleCount: number;
  /** Populated on single-record reads only. */
  roles: AppRole[];
}

/** Write DTO — mirrors CMS.API AppUserRequest. No password field. */
export interface AppUserRequest {
  pkid: number;
  userId: string;
  userName: string;
  isActive: boolean;
  rolePkids: number[];
}

/** Search DTO — mirrors CMS.API AppUserQuery. */
export interface AppUserQuery {
  keyword?: string | null;
  isActive?: boolean | null;
  rolePkid?: number | null;
}
