using System;
using System.IO;

internal static class AppPaths
{
    internal static readonly string DataRoot = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RuankaoPracticeNotebook");

    internal static string WebDirectory(string dataRoot)
    {
        // Keep the v1 file URL and Edge profile stable when the executable is moved.
        return Path.Combine(dataRoot, "App");
    }

    internal static string Page(string dataRoot)
    {
        return Path.Combine(WebDirectory(dataRoot), "index.html");
    }

    internal static string Profile(string dataRoot)
    {
        return Path.Combine(dataRoot, "Profile");
    }
}
