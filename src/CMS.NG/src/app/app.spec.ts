import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ConfirmationService, MessageService } from 'primeng/api';
import { App } from './app';

const ROLE_CLAIM = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

/** Builds a fake (unsigned-payload) JWT carrying the given roles — enough for the client to read. */
function tokenWithRoles(roles: string[]): string {
  const payload = { [ROLE_CLAIM]: roles, UserName: 'Helen' };
  const base64url = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${base64url}.signature`;
}

/** Seeds session storage with a signed-in profile so the app shell renders. */
function signIn(roles: string[]): void {
  sessionStorage.setItem(
    'cms.auth',
    JSON.stringify({ userId: 'helen', userName: 'Helen', accessToken: tokenWithRoles(roles) }),
  );
}

describe('App', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        provideNoopAnimations(),
        MessageService,
        ConfirmationService,
      ],
    }).compileComponents();
  });

  afterEach(() => sessionStorage.clear());

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  /** Nav group labels, in sidebar order. */
  function groupLabels(compiled: HTMLElement): string[] {
    return Array.from(compiled.querySelectorAll('.nav-group__label')).map((el) =>
      el.textContent!.trim(),
    );
  }

  /** Nav links as label → href, keyed by label so assertions do not depend on ordering. */
  function navLinks(compiled: HTMLElement): Record<string, string | null> {
    return Object.fromEntries(
      Array.from(compiled.querySelectorAll('a.nav-item')).map((el) => [
        el.textContent!.trim(),
        el.getAttribute('href'),
      ]),
    );
  }

  it('renders the nav groups in the order given by spec/ui-sample-list.png', () => {
    signIn(['Admin']);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(groupLabels(fixture.nativeElement)).toEqual([
      '首頁 Home',
      '課程管理 Course',
      '系統管理 Admin',
    ]);
  });

  it('renders a link for every implemented feature, and none for unbuilt ones', () => {
    signIn(['Admin']);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(navLinks(fixture.nativeElement)).toEqual({
      '上稿作業 FeaturedPromoItem': '/featured-promo-items',
      '課程 Course': '/courses',
      '合作廠商 Partner': '/partners',
      '課程群組 CourseGroup': '/course-groups',
      '使用者 AppUser': '/app-users',
      '角色 AppRole': '/app-roles',
      '發布狀態 PublishStatus': '/publish-statuses',
    });
  });

  it('shows the 系統管理 Admin group only when the roles include "Admin"', () => {
    signIn(['Admin', 'User']);
    const adminFixture = TestBed.createComponent(App);
    adminFixture.detectChanges();
    expect(groupLabels(adminFixture.nativeElement)).toContain('系統管理 Admin');
  });

  it('hides the 系統管理 Admin group for a user without the "Admin" role', () => {
    signIn(['User']);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const labels = groupLabels(fixture.nativeElement);
    expect(labels).not.toContain('系統管理 Admin');
    // The non-admin groups still render.
    expect(labels).toEqual(['首頁 Home', '課程管理 Course']);
  });

  it('renders no shell (just the router-outlet) when signed out', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.sidebar')).toBeNull();
    expect(fixture.nativeElement.querySelector('.topbar')).toBeNull();
  });

  it('renders the signed-in user name in the top bar', () => {
    signIn(['User']);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.topbar__username')!.textContent,
    ).toContain('Helen');
  });
});
