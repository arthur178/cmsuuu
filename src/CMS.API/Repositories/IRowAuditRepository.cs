using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IRowAuditRepository
{
    /// <summary>
    /// The audit history for one record — every <c>RowAudit</c> row matching <paramref name="tableName"/>
    /// and the record's <paramref name="pkid"/>, newest change first.
    /// </summary>
    Task<IEnumerable<RowAuditEntry>> GetForRecordAsync(string tableName, int pkid);
}
