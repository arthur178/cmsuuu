using System.Data;
using System.Reflection;
using System.Security.Claims;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Infrastructure;

/// <summary>
/// Cross-cutting audit writer. Repositories call one of the <c>Log*</c> methods after an Insert /
/// Update / Delete and it writes a single <c>RowAudit</c> row describing the change. Generic over the
/// entity type via reflection, so no per-table code is needed.
/// </summary>
public interface IRowAuditWriter
{
    /// <summary>
    /// Audit an insert. ActionDesc = the entity's first string property value. When
    /// <paramref name="db"/> is supplied the audit row is written on that connection (and
    /// <paramref name="tx"/> when given), so it commits or rolls back atomically with the change;
    /// otherwise the writer opens its own connection.
    /// </summary>
    Task LogInsertAsync<T>(string tableName, T entity, IDbConnection? db = null, IDbTransaction? tx = null)
        where T : notnull;

    /// <summary>
    /// Audit an update. ActionDesc = the comma-separated names of the properties whose value changed
    /// between <paramref name="before"/> and <paramref name="after"/>. No row is written when nothing
    /// changed. See <see cref="LogInsertAsync{T}"/> for the <paramref name="db"/>/<paramref name="tx"/>
    /// semantics.
    /// </summary>
    Task LogUpdateAsync<T>(string tableName, T before, T after, IDbConnection? db = null, IDbTransaction? tx = null)
        where T : notnull;

    /// <summary>
    /// Audit a delete. ActionDesc = the deleted entity's first string property value. See
    /// <see cref="LogInsertAsync{T}"/> for the <paramref name="db"/>/<paramref name="tx"/> semantics.
    /// </summary>
    Task LogDeleteAsync<T>(string tableName, T entity, IDbConnection? db = null, IDbTransaction? tx = null)
        where T : notnull;
}

/// <summary>
/// Reflection-based <see cref="IRowAuditWriter"/>. The UserName is read from the current request's JWT
/// (the "UserName" claim set at login, falling back to the standard name claim); with no authenticated
/// user it records "system". The row's pkid is found by a case-insensitive "pkid" property lookup.
/// </summary>
public class RowAuditWriter(
    IDbConnectionFactory connectionFactory,
    IHttpContextAccessor httpContextAccessor) : IRowAuditWriter
{
    /// <summary>ActionDesc column is <c>varchar(1000)</c> — longer values are truncated to fit.</summary>
    public const int MaxActionDescLength = 1000;

    private const string InsertSql = """
        INSERT INTO RowAudit (TableName, UserName, PrimaryKeyValues, ActionType, ActionDesc, [DateTime])
        VALUES (@TableName, @UserName, @PrimaryKeyValues, @ActionType, @ActionDesc, @DateTime);
        """;

    public Task LogInsertAsync<T>(string tableName, T entity, IDbConnection? db = null, IDbTransaction? tx = null)
        where T : notnull
        => InsertAsync(BuildInsert(tableName, entity), db, tx);

    public Task LogDeleteAsync<T>(string tableName, T entity, IDbConnection? db = null, IDbTransaction? tx = null)
        where T : notnull
        => InsertAsync(BuildDelete(tableName, entity), db, tx);

    public Task LogUpdateAsync<T>(string tableName, T before, T after, IDbConnection? db = null, IDbTransaction? tx = null)
        where T : notnull
    {
        var audit = BuildUpdate(tableName, before, after);
        // Nothing changed — skip the row entirely rather than write a no-op audit.
        return audit is null ? Task.CompletedTask : InsertAsync(audit, db, tx);
    }

    /// <summary>Builds (without persisting) the audit row for an insert. Exposed for unit testing.</summary>
    public RowAudit BuildInsert<T>(string tableName, T entity) where T : notnull =>
        NewAudit(tableName, entity, "Insert", FirstStringValue(entity));

    /// <summary>Builds (without persisting) the audit row for a delete. Exposed for unit testing.</summary>
    public RowAudit BuildDelete<T>(string tableName, T entity) where T : notnull =>
        NewAudit(tableName, entity, "Delete", FirstStringValue(entity));

    /// <summary>
    /// Builds (without persisting) the audit row for an update, or null when no property changed.
    /// Exposed for unit testing.
    /// </summary>
    public RowAudit? BuildUpdate<T>(string tableName, T before, T after) where T : notnull
    {
        var changed = ChangedPropertyNames(before, after);
        if (changed.Count == 0) return null;

        return NewAudit(tableName, after, "Update", string.Join(", ", changed));
    }

    private RowAudit NewAudit<T>(string tableName, T entity, string actionType, string? actionDesc)
        where T : notnull => new()
        {
            TableName = tableName,
            UserName = ResolveUserName(),
            PrimaryKeyValues = PkidValue(entity),
            ActionType = actionType,
            ActionDesc = Truncate(actionDesc),
            DateTime = DateTime.Now,
        };

    /// <summary>
    /// Persists the audit row. When a connection is supplied it is written on that connection (and
    /// transaction) so it shares the caller's atomicity; otherwise the writer opens and closes its own.
    /// </summary>
    private async Task InsertAsync(RowAudit audit, IDbConnection? db = null, IDbTransaction? tx = null)
    {
        if (db is not null)
        {
            await db.ExecuteAsync(InsertSql, audit, tx);
            return;
        }

        using var owned = connectionFactory.Create();
        await owned.ExecuteAsync(InsertSql, audit);
    }

    /// <summary>
    /// UserName from the current request's identity: the "UserName" claim, else the standard name
    /// claim, else "system" when there is no authenticated user.
    /// </summary>
    private string ResolveUserName()
    {
        var user = httpContextAccessor.HttpContext?.User;
        var name = user?.FindFirstValue("UserName") ?? user?.FindFirstValue(ClaimTypes.Name);
        return string.IsNullOrWhiteSpace(name) ? "system" : name;
    }

    /// <summary>Case-insensitive "pkid" property value as a string, or "" when absent/null.</summary>
    private static string PkidValue(object entity)
    {
        var pkid = OrderedProperties(entity.GetType())
            .FirstOrDefault(p => string.Equals(p.Name, "pkid", StringComparison.OrdinalIgnoreCase));
        return pkid?.GetValue(entity)?.ToString() ?? string.Empty;
    }

    /// <summary>The value of the first <see cref="string"/> property, in declaration order.</summary>
    private static string? FirstStringValue(object entity)
    {
        var prop = OrderedProperties(entity.GetType())
            .FirstOrDefault(p => p.PropertyType == typeof(string));
        return prop?.GetValue(entity) as string;
    }

    /// <summary>
    /// Names of the properties whose value differs between <paramref name="before"/> and
    /// <paramref name="after"/>, in declaration order, compared with <see cref="object.Equals(object?, object?)"/>.
    /// </summary>
    private static List<string> ChangedPropertyNames<T>(T before, T after)
    {
        var changed = new List<string>();
        foreach (var prop in OrderedProperties(typeof(T)))
        {
            if (!prop.CanRead) continue;
            if (!Equals(prop.GetValue(before), prop.GetValue(after)))
                changed.Add(prop.Name);
        }
        return changed;
    }

    /// <summary>
    /// Public instance properties in declaration order. <see cref="Type.GetProperties()"/> makes no
    /// ordering guarantee, so we sort by metadata token, which follows source declaration order.
    /// </summary>
    private static IEnumerable<PropertyInfo> OrderedProperties(Type type) =>
        type.GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .OrderBy(p => p.MetadataToken);

    private static string? Truncate(string? value) =>
        value is { Length: > MaxActionDescLength } ? value[..MaxActionDescLength] : value;
}
