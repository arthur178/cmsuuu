using System.Security.Cryptography;
using System.Text;

namespace CMS.API.Infrastructure;

/// <summary>
/// Password hashing used when seeding / resetting an AppUser password.
/// SHA-256 over the UTF-8 bytes of the plaintext, Base64-encoded.
/// </summary>
public static class PasswordHasher
{
    public static string HashSha256(string plaintext)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(plaintext));
        return Convert.ToBase64String(bytes);
    }
}
