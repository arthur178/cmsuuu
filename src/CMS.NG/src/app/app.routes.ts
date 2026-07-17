import { Routes } from '@angular/router';
import { authGuard } from '@core/guards/auth.guard';

/** Feature routes — every one is gated by {@link authGuard} via the guarded parent below. */
const appRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'app-roles' },
  {
    path: 'profile',
    loadComponent: () => import('@features/profile/profile').then((m) => m.Profile),
  },
  {
    path: 'app-roles',
    loadComponent: () =>
      import('@features/app-roles/app-role-list/app-role-list').then((m) => m.AppRoleList),
  },
  {
    path: 'app-roles/new',
    loadComponent: () =>
      import('@features/app-roles/app-role-form/app-role-form').then((m) => m.AppRoleForm),
  },
  {
    path: 'app-roles/:pkid/edit',
    loadComponent: () =>
      import('@features/app-roles/app-role-form/app-role-form').then((m) => m.AppRoleForm),
  },
  {
    path: 'app-roles/:pkid',
    loadComponent: () =>
      import('@features/app-roles/app-role-detail/app-role-detail').then((m) => m.AppRoleDetail),
  },
  {
    path: 'app-users',
    loadComponent: () =>
      import('@features/app-users/app-user-list/app-user-list').then((m) => m.AppUserList),
  },
  {
    path: 'app-users/new',
    loadComponent: () =>
      import('@features/app-users/app-user-form/app-user-form').then((m) => m.AppUserForm),
  },
  {
    path: 'app-users/:pkid/edit',
    loadComponent: () =>
      import('@features/app-users/app-user-form/app-user-form').then((m) => m.AppUserForm),
  },
  {
    path: 'app-users/:pkid',
    loadComponent: () =>
      import('@features/app-users/app-user-detail/app-user-detail').then((m) => m.AppUserDetail),
  },
  {
    path: 'publish-statuses',
    loadComponent: () =>
      import('@features/publish-statuses/publish-status-list/publish-status-list').then(
        (m) => m.PublishStatusList,
      ),
  },
  {
    path: 'publish-statuses/new',
    loadComponent: () =>
      import('@features/publish-statuses/publish-status-form/publish-status-form').then(
        (m) => m.PublishStatusForm,
      ),
  },
  {
    path: 'publish-statuses/:pkid/edit',
    loadComponent: () =>
      import('@features/publish-statuses/publish-status-form/publish-status-form').then(
        (m) => m.PublishStatusForm,
      ),
  },
  {
    path: 'publish-statuses/:pkid',
    loadComponent: () =>
      import('@features/publish-statuses/publish-status-detail/publish-status-detail').then(
        (m) => m.PublishStatusDetail,
      ),
  },
  {
    path: 'partners',
    loadComponent: () =>
      import('@features/partners/partner-list/partner-list').then((m) => m.PartnerList),
  },
  {
    path: 'partners/new',
    loadComponent: () =>
      import('@features/partners/partner-form/partner-form').then((m) => m.PartnerForm),
  },
  {
    path: 'partners/:pkid/edit',
    loadComponent: () =>
      import('@features/partners/partner-form/partner-form').then((m) => m.PartnerForm),
  },
  {
    path: 'partners/:pkid',
    loadComponent: () =>
      import('@features/partners/partner-detail/partner-detail').then((m) => m.PartnerDetail),
  },
  {
    path: 'course-groups',
    loadComponent: () =>
      import('@features/course-groups/course-group-list/course-group-list').then(
        (m) => m.CourseGroupList,
      ),
  },
  {
    path: 'course-groups/new',
    loadComponent: () =>
      import('@features/course-groups/course-group-form/course-group-form').then(
        (m) => m.CourseGroupForm,
      ),
  },
  {
    path: 'course-groups/:pkid/edit',
    loadComponent: () =>
      import('@features/course-groups/course-group-form/course-group-form').then(
        (m) => m.CourseGroupForm,
      ),
  },
  {
    path: 'course-groups/:pkid',
    loadComponent: () =>
      import('@features/course-groups/course-group-detail/course-group-detail').then(
        (m) => m.CourseGroupDetail,
      ),
  },
  {
    path: 'featured-promo-items',
    loadComponent: () =>
      import(
        '@features/featured-promo-items/featured-promo-item-list/featured-promo-item-list'
      ).then((m) => m.FeaturedPromoItemList),
  },
  {
    path: 'courses',
    loadComponent: () =>
      import('@features/courses/course-list/course-list').then((m) => m.CourseList),
  },
  {
    path: 'courses/new',
    loadComponent: () =>
      import('@features/courses/course-form/course-form').then((m) => m.CourseForm),
  },
  {
    path: 'courses/:pkid/edit',
    loadComponent: () =>
      import('@features/courses/course-form/course-form').then((m) => m.CourseForm),
  },
  {
    path: 'courses/:pkid/sheet',
    loadComponent: () =>
      import('@features/courses/course-sheet/course-sheet').then((m) => m.CourseSheet),
  },
  {
    path: 'courses/:pkid',
    loadComponent: () =>
      import('@features/courses/course-detail/course-detail').then((m) => m.CourseDetail),
  },
  { path: '**', redirectTo: 'app-roles' },
];

export const routes: Routes = [
  // Public — the login page must stay reachable without a token.
  {
    path: 'login',
    loadComponent: () => import('@features/auth/login/login').then((m) => m.Login),
  },
  // Everything else requires an authenticated session.
  {
    path: '',
    canActivateChild: [authGuard],
    children: appRoutes,
  },
];
