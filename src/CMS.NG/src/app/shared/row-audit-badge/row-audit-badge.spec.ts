import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { RowAuditEntry } from '@core/models/row-audit.model';
import { RowAuditService } from '@core/services/row-audit.service';
import { RowAuditBadge } from './row-audit-badge';

const HISTORY: RowAuditEntry[] = [
  // Newest first — as the endpoint returns it.
  { dateTime: '2026-06-04T14:30:00', userName: 'alice', actionType: 'Update', actionDesc: 'Title, Description' },
  { dateTime: '2026-06-01T09:00:00', userName: 'bob', actionType: 'Insert', actionDesc: '課程 A' },
];

describe('RowAuditBadge', () => {
  let fixture: ComponentFixture<RowAuditBadge>;
  let service: jasmine.SpyObj<RowAuditService>;

  async function setup(
    inputs: { tableName: string; pkid: number },
    history: RowAuditEntry[] = HISTORY,
  ): Promise<void> {
    service = jasmine.createSpyObj<RowAuditService>('RowAuditService', ['getForRecord']);
    service.getForRecord.and.returnValue(of(history));

    await TestBed.configureTestingModule({
      imports: [RowAuditBadge],
      providers: [provideNoopAnimations(), { provide: RowAuditService, useValue: service }],
    }).compileComponents();

    fixture = TestBed.createComponent(RowAuditBadge);
    fixture.componentRef.setInput('tableName', inputs.tableName);
    fixture.componentRef.setInput('pkid', inputs.pkid);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('fetches this record history filtered by tableName + pkid', async () => {
    await setup({ tableName: 'Course', pkid: 123 });

    expect(service.getForRecord).toHaveBeenCalledOnceWith('Course', 123);
  });

  it('shows the most recent audit record inline on the badge', async () => {
    await setup({ tableName: 'Course', pkid: 123 });

    const latest = el().querySelector('[data-testid="row-audit-latest"]');
    expect(latest).not.toBeNull();
    // The latest change is the head of the newest-first list.
    expect(latest?.textContent).toContain('Update');
    expect(latest?.textContent).toContain('alice');
    expect(latest?.textContent).toContain('2026-06-04 14:30');
    // The neutral empty state is not shown when there is history.
    expect(el().querySelector('[data-testid="row-audit-empty"]')).toBeNull();
  });

  it('opens the dialog with the full audit trail, newest first', async () => {
    await setup({ tableName: 'Course', pkid: 123 });

    el().querySelector<HTMLButtonElement>('[data-testid="row-audit-badge"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rows = document.querySelectorAll('[data-testid="row-audit-entry"]');
    expect(rows.length).toBe(2);
    // Row order mirrors the newest-first payload: Update (6/4) before Insert (6/1).
    expect(rows[0].textContent).toContain('Update');
    expect(rows[0].textContent).toContain('alice');
    expect(rows[1].textContent).toContain('Insert');
    expect(rows[1].textContent).toContain('bob');
  });

  it('renders a neutral "no history" state on the badge when empty', async () => {
    await setup({ tableName: 'Course', pkid: 123 }, []);

    expect(el().querySelector('[data-testid="row-audit-latest"]')).toBeNull();
    const empty = el().querySelector('[data-testid="row-audit-empty"]');
    expect(empty).not.toBeNull();
    expect(empty?.textContent).toContain('No history');
  });

  it('shows the "no history yet" empty state inside the dialog when empty', async () => {
    await setup({ tableName: 'Course', pkid: 123 }, []);

    el().querySelector<HTMLButtonElement>('[data-testid="row-audit-badge"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const empty = document.querySelector('[data-testid="row-audit-dialog-empty"]');
    expect(empty).not.toBeNull();
    expect(empty?.textContent).toContain('No history yet');
    expect(document.querySelectorAll('[data-testid="row-audit-entry"]').length).toBe(0);
  });

  it('skips the fetch and shows "no history" when the record has no pkid yet', async () => {
    await setup({ tableName: 'Course', pkid: 0 });

    expect(service.getForRecord).not.toHaveBeenCalled();
    expect(el().querySelector('[data-testid="row-audit-empty"]')).not.toBeNull();
  });
});
