import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgClass } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MenuModule } from 'primeng/menu';
import { MenuItem } from 'primeng/api';

import { AuthService } from '@core/services/auth.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

interface NavGroup {
  label: string;
  icon: string;
  expanded: boolean;
  items: NavItem[];
  /** When set, the group is shown only to users whose roles include this role. */
  requiresRole?: string;
}

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgClass,
    ButtonModule,
    ToastModule,
    ConfirmDialogModule,
    MenuModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly title = signal('UWA');
  protected readonly collapsed = signal(false);

  protected readonly isAuthenticated = this.auth.isAuthenticated;
  protected readonly userName = this.auth.userName;

  /** Popup menu behind the signed-in user's name in the top bar. */
  protected readonly userMenuItems: MenuItem[] = [
    {
      label: '我的資料 My Profile',
      icon: 'pi pi-user-edit',
      command: () => void this.router.navigate(['/profile']),
    },
    { label: '登出 Logout', icon: 'pi pi-sign-out', command: () => this.logout() },
  ];

  protected readonly navGroups = signal<NavGroup[]>([
    {
      label: '首頁 Home',
      icon: 'pi pi-home',
      expanded: true,
      items: [
        {
          label: '上稿作業 FeaturedPromoItem',
          icon: 'pi pi-calendar',
          route: '/featured-promo-items',
        },
      ],
    },
    {
      label: '課程管理 Course',
      icon: 'pi pi-book',
      expanded: true,
      items: [
        { label: '課程 Course', icon: 'pi pi-book', route: '/courses' },
        { label: '合作廠商 Partner', icon: 'pi pi-briefcase', route: '/partners' },
        { label: '課程群組 CourseGroup', icon: 'pi pi-sitemap', route: '/course-groups' },
      ],
    },
    {
      label: '系統管理 Admin',
      icon: 'pi pi-shield',
      expanded: true,
      requiresRole: 'Admin',
      items: [
        { label: '使用者 AppUser', icon: 'pi pi-user', route: '/app-users' },
        { label: '角色 AppRole', icon: 'pi pi-id-card', route: '/app-roles' },
        { label: '發布狀態 PublishStatus', icon: 'pi pi-flag', route: '/publish-statuses' },
      ],
    },
  ]);

  /** Nav groups visible to the current user — role-gated groups drop out without the required role. */
  protected readonly visibleNavGroups = computed(() => {
    const roles = this.auth.roles();
    return this.navGroups().filter((group) => !group.requiresRole || roles.includes(group.requiresRole));
  });

  protected logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  protected toggleSidebar(): void {
    this.collapsed.update((value) => !value);
  }

  protected toggleGroup(group: NavGroup): void {
    this.navGroups.update((groups) =>
      groups.map((g) => (g.label === group.label ? { ...g, expanded: !g.expanded } : g)),
    );
  }
}
