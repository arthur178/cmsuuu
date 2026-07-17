namespace CMS.API.Models;

/// <summary>Slim option used to populate p-select / p-multiselect controls.</summary>
public class LookupItem
{
    public int Pkid { get; set; }
    public string Label { get; set; } = string.Empty;
}
