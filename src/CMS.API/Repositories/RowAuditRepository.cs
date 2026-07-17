using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class RowAuditRepository(IDbConnectionFactory connectionFactory) : IRowAuditRepository
{
    // PrimaryKeyValues stores the pkid rendered as a string (see RowAuditWriter.PkidValue), so we match
    // on the string form of the requested pkid. Newest first: DateTime descending, with pkid as a stable
    // tie-break for changes that share a timestamp.
    private const string SelectForRecord = """
        SELECT  [DateTime]  AS [DateTime],
                UserName    AS UserName,
                ActionType  AS ActionType,
                ActionDesc  AS ActionDesc
        FROM    RowAudit
        WHERE   TableName = @TableName AND PrimaryKeyValues = @Pkid
        ORDER BY [DateTime] DESC, pkid DESC
        """;

    public async Task<IEnumerable<RowAuditEntry>> GetForRecordAsync(string tableName, int pkid)
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<RowAuditEntry>(
            SelectForRecord, new { TableName = tableName, Pkid = pkid.ToString() });
    }
}
