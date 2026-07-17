using System.Data;
using Microsoft.Data.SqlClient;

namespace CMS.API.Infrastructure;

public interface IDbConnectionFactory
{
    IDbConnection Create();
}

public class SqlDbConnectionFactory(IConfiguration configuration) : IDbConnectionFactory
{
    private readonly string _connectionString =
        configuration.GetConnectionString("CMS")
        ?? throw new InvalidOperationException("Connection string 'CMS' is not configured.");

    public IDbConnection Create() => new SqlConnection(_connectionString);
}
