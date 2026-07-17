namespace CMS.API.Models;

/// <summary>
/// A single row in the <c>RowAudit</c> table — one record per Insert / Update / Delete applied to
/// any business table. Built by <see cref="Infrastructure.RowAuditWriter"/> via reflection.
/// </summary>
public class RowAudit
{
    /// <summary>IDENTITY column — never written on insert; the database assigns it.</summary>
    public int Pkid { get; set; }

    /// <summary>The audited table, e.g. "Course". Maps to <c>varchar(50)</c>.</summary>
    public string TableName { get; set; } = string.Empty;

    /// <summary>Signed-in user's UserName, or "system" when there is no authenticated user.</summary>
    public string UserName { get; set; } = string.Empty;

    /// <summary>The audited row's pkid, rendered as a string.</summary>
    public string PrimaryKeyValues { get; set; } = string.Empty;

    /// <summary>"Insert" | "Update" | "Delete".</summary>
    public string ActionType { get; set; } = string.Empty;

    /// <summary>
    /// Insert/Delete: the entity's first string property value. Update: a comma-separated list of the
    /// property names whose value changed. Truncated to
    /// <see cref="Infrastructure.RowAuditWriter.MaxActionDescLength"/> characters.
    /// </summary>
    public string? ActionDesc { get; set; }

    /// <summary>When the change happened (now).</summary>
    public DateTime DateTime { get; set; }
}
