/** One RowAudit entry for a record — mirrors CMS.API RowAuditEntry. */
export interface RowAuditEntry {
  /** SQL `datetime` — an ISO string with no timezone, e.g. `2026-06-04T14:30:00`. */
  dateTime: string;
  userName: string;
  actionType: string;
  actionDesc: string | null;
}
