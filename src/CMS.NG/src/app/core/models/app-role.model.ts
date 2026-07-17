import { AppUser } from './app-user.model';

/** Response model — mirrors CMS.API AppRole. */
export interface AppRole {
  pkid: number;
  roleId: string;
  roleName: string;
  permissionLevel: number;
  description: string | null;
  /** AppUserRole n-n count. */
  userCount: number;
  /** Populated on single-record reads only. */
  users: AppUser[];
}

/** Write DTO — mirrors CMS.API AppRoleRequest. */
export interface AppRoleRequest {
  pkid: number;
  roleId: string;
  roleName: string;
  permissionLevel: number;
  description: string | null;
  userPkids: number[];
}

/** Search DTO — mirrors CMS.API AppRoleQuery. */
export interface AppRoleQuery {
  keyword?: string | null;
  permissionLevelFrom?: number | null;
  permissionLevelTo?: number | null;
}
