using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IPartnerRepository
{
    Task<IEnumerable<Partner>> GetAllAsync();
    Task<IEnumerable<Partner>> QueryAsync(PartnerQuery query);
    Task<Partner?> GetByPkidAsync(short pkid);
    Task<short> CreateAsync(PartnerRequest request);
    Task<bool> UpdateAsync(PartnerRequest request);
    Task<bool> DeleteAsync(short pkid);

    /// <summary>
    /// True when any Course, Certification, PartnerCourseGroup, Promotion2 or Seminar row
    /// references this partner. Seminar is included deliberately: its Partner_pkid has no FK
    /// constraint, so the database would let the delete through and orphan those rows.
    /// </summary>
    Task<bool> IsInUseAsync(short pkid);
}
