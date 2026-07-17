import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageService } from 'primeng/api';

import { Partner } from '@core/models/partner.model';
import { PartnerService } from '@core/services/partner.service';
import { RowAuditBadge } from '@shared/row-audit-badge/row-audit-badge';

@Component({
  selector: 'app-partner-detail',
  imports: [ButtonModule, RowAuditBadge],
  templateUrl: './partner-detail.html',
  styleUrl: './partner-detail.scss',
})
export class PartnerDetail implements OnInit {
  private readonly service = inject(PartnerService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  protected readonly partner = signal<Partner | null>(null);
  protected readonly loading = signal(false);

  /** True when any child table references this partner — delete would be rejected with 409. */
  protected readonly inUse = signal(false);

  ngOnInit(): void {
    const pkid = Number(this.route.snapshot.paramMap.get('pkid'));
    if (!pkid) {
      this.back();
      return;
    }

    this.loading.set(true);
    this.service.getByPkid(pkid).subscribe({
      next: (partner) => {
        this.partner.set(partner);
        this.inUse.set(
          partner.courseCount > 0 ||
            partner.certificationCount > 0 ||
            partner.courseGroupCount > 0 ||
            partner.promotionCount > 0 ||
            partner.seminarCount > 0,
        );
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messageService.add({ severity: 'error', summary: '錯誤', detail: '載入合作廠商失敗。' });
      },
    });
  }

  protected edit(): void {
    const partner = this.partner();
    if (partner) this.router.navigate(['/partners', partner.pkid, 'edit']);
  }

  protected back(): void {
    this.router.navigate(['/partners']);
  }
}
