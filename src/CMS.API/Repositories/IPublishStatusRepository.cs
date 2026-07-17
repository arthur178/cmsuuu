using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IPublishStatusRepository
{
    Task<IEnumerable<PublishStatus>> GetAllAsync();
    Task<IEnumerable<PublishStatus>> QueryAsync(PublishStatusQuery query);
    Task<PublishStatus?> GetByPkidAsync(byte pkid);

    /// <summary>Inserts the row and echoes back the caller-supplied pkid (no SCOPE_IDENTITY here).</summary>
    Task<byte> CreateAsync(PublishStatusRequest request);

    Task<bool> UpdateAsync(PublishStatusRequest request);
    Task<bool> DeleteAsync(byte pkid);

    /// <summary>True when a row already occupies this pkid.</summary>
    Task<bool> PkidExistsAsync(byte pkid);

    /// <summary>True when any Course or Promotion2 row references this status — delete would violate the FK.</summary>
    Task<bool> IsInUseAsync(byte pkid);
}
