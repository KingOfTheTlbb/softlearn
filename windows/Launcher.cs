using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class Launcher
{
    [STAThread]
    private static void Main()
    {
        try
        {
            string appDirectory = AppDomain.CurrentDomain.BaseDirectory;
            string page = AppPaths.Page(AppPaths.DataRoot);
            if (!File.Exists(page))
                throw new FileNotFoundException("找不到刷题页面。请重新运行安装包。");

            string edge = FindEdge();
            if (edge == null)
                throw new InvalidOperationException("请先安装 Microsoft Edge，再从桌面打开软考练习册。");

            string profile = AppPaths.Profile(AppPaths.DataRoot);
            Directory.CreateDirectory(profile);
            var startInfo = new ProcessStartInfo
            {
                FileName = edge,
                Arguments = "--no-first-run --no-default-browser-check --user-data-dir=\"" +
                    profile + "\" --app=\"" + new Uri(page).AbsoluteUri + "\"",
                UseShellExecute = false,
                WorkingDirectory = appDirectory
            };
            using (Process.Start(startInfo)) { }
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "软考练习册", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static string FindEdge()
    {
        const string appPath = @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe";
        foreach (RegistryHive hive in new[] { RegistryHive.CurrentUser, RegistryHive.LocalMachine })
        {
            foreach (RegistryView view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
            {
                using (var root = RegistryKey.OpenBaseKey(hive, view))
                using (var key = root.OpenSubKey(appPath))
                {
                    string path = key == null ? null : key.GetValue(null) as string;
                    if (!String.IsNullOrWhiteSpace(path) && File.Exists(path.Trim('"')))
                        return path.Trim('"');
                }
            }
        }

        string[] roots = {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
        };
        foreach (string root in roots)
        {
            if (String.IsNullOrEmpty(root)) continue;
            string path = Path.Combine(root, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(path)) return path;
        }
        return null;
    }
}
