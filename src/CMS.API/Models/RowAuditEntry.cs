namespace CMS.API.Models;

/// <summary>
/// A single audit entry returned to the client for one record's history — the read-side projection of
/// <see cref="RowAudit"/>. Carries only the columns a viewer needs (no TableName / PrimaryKeyValues,
/// which the caller already knows).
/// </summary>
public class RowAuditEntry
{
    /// <summary>When the change happened.</summary>
    public DateTime DateTime { get; set; }

    /// <summary>The user who made the change, or "system" when unauthenticated.</summary>
    public string UserName { get; set; } = string.Empty;

    /// <summary>"Insert" | "Update" | "Delete".</summary>
    public string ActionType { get; set; } = string.Empty;

    /// <summary>Insert/Delete: the row's first string column. Update: the changed-column list.</summary>
    public string? ActionDesc { get; set; }
}
