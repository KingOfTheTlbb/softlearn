using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("软考练习册安装程序")]
[assembly: AssemblyProduct("软考练习册")]
[assembly: AssemblyFileVersion("1.2.0.0")]
[assembly: AssemblyVersion("1.2.0.0")]

internal static class Setup
{
    private const string ProductName = "软考练习册";
    private const string LauncherFile = "Ruankao.exe";
    private const string MaintenanceFile = "Maintenance.exe";
    private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\RuankaoPracticeNotebook";
    private const string OwnerFile = ".ruankao-install";
    private const string OwnerId = "RuankaoPracticeNotebook";
    private static readonly string[] WebFiles = { "index.html", "style.css", "app.js", "questions.js", "annual.js" };
    private static readonly string SetupFile = Assembly.GetExecutingAssembly().Location;
    private static readonly string DefaultApp = AppPaths.WebDirectory(AppPaths.DataRoot);
    private static readonly string Desktop = Environment.GetFolderPath(
        Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolderOption.DoNotVerify);

    [STAThread]
    private static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
#if TEST_BUILD
            if (args.Length == 2 && args[0] == "--test")
            {
                string root = Path.GetFullPath(args[1]);
                TestInstall(root);
                return 0;
            }
#endif
            if (args.Length == 1 && args[0] == "--uninstall")
                return StartUninstall();
            if (args.Length == 2 && args[0] == "--uninstall-worker")
            {
                try
                {
                    using (Process parent = Process.GetProcessById(Int32.Parse(args[1])))
                        if (!parent.WaitForExit(10000)) throw new IOException("请关闭安装程序后重试。");
                }
                catch (ArgumentException) { }
                string installed = ReadInstalledLocation() ?? DefaultApp;
                Remove(installed, AppPaths.DataRoot, Desktop, true);
                MessageBox.Show("已卸载。学习记录保留在本机，重新安装后可以继续使用。",
                    ProductName, MessageBoxButtons.OK, MessageBoxIcon.Information);
                return 0;
            }

            return ShowInstaller();
        }
        catch (Exception error)
        {
#if TEST_BUILD
            if (args.Length > 0 && args[0] == "--test")
            {
                File.WriteAllText(Path.Combine(args[1], "error.txt"), error.ToString());
                return 1;
            }
#endif
            MessageBox.Show(error.Message, ProductName, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    private static int ShowInstaller()
    {
        using (var form = new Form())
        using (var title = new Label())
        using (var detail = new Label())
        using (var pathLabel = new Label())
        using (var installPath = new TextBox())
        using (var browse = new Button())
        using (var install = new Button())
        using (var cancel = new Button())
        using (var openWhenReady = new CheckBox())
        {
            form.Text = ProductName + " · 安装";
            form.StartPosition = FormStartPosition.CenterScreen;
            form.FormBorderStyle = FormBorderStyle.FixedDialog;
            form.MaximizeBox = false;
            form.MinimizeBox = false;
            form.AutoScaleMode = AutoScaleMode.Dpi;
            form.ClientSize = new Size(525, 295);
            form.BackColor = Color.FromArgb(245, 247, 243);
            form.Font = new Font("Microsoft YaHei UI", 10);
            form.Icon = Icon.ExtractAssociatedIcon(SetupFile);

            title.Text = "安装软考练习册";
            title.Location = new Point(23, 22);
            title.AutoSize = true;
            title.Font = new Font(form.Font.FontFamily, 18, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(17, 70, 56);

            detail.Text = "安装后，双击桌面上的「软考练习册」即可刷题。\n内置题库支持离线练习，学习记录保存在本机。";
            detail.Location = new Point(26, 74);
            detail.Size = new Size(470, 52);

            string previousApp = ReadInstalledLocation();
            string installed = null;
            pathLabel.Text = "安装路径";
            pathLabel.Location = new Point(24, 135);
            pathLabel.AutoSize = true;
            installPath.Text = previousApp ?? DefaultApp;
            installPath.AccessibleName = "安装路径";
            installPath.Location = new Point(26, 161);
            installPath.Size = new Size(372, 30);
            browse.Text = "浏览…";
            browse.Location = new Point(406, 158);
            browse.Size = new Size(94, 32);
            browse.Click += (sender, args) =>
            {
                using (var dialog = new FolderBrowserDialog())
                {
                    dialog.Description = "选择安装位置。安装程序会在所选位置下创建「软考练习册」文件夹。";
                    dialog.ShowNewFolderButton = true;
                    if (Directory.Exists(installPath.Text)) dialog.SelectedPath = installPath.Text;
                    if (dialog.ShowDialog(form) != DialogResult.OK) return;
                    string selected = dialog.SelectedPath;
                    installPath.Text = SamePath(selected, installPath.Text) ||
                        SamePath(selected, DefaultApp) || IsOwned(selected)
                        ? selected : Path.Combine(selected, ProductName);
                }
            };
            openWhenReady.Text = "安装后打开";
            openWhenReady.Location = new Point(24, 205);
            openWhenReady.AutoSize = true;
            openWhenReady.Checked = true;

            install.Text = "安装";
            install.Location = new Point(298, 242);
            install.Size = new Size(96, 35);
            install.BackColor = Color.FromArgb(22, 96, 70);
            install.ForeColor = Color.White;
            install.FlatStyle = FlatStyle.Flat;
            install.FlatAppearance.BorderSize = 0;
            install.Click += (sender, args) =>
            {
                try
                {
                    installed = ValidateInstallPath(installPath.Text, AppPaths.DataRoot);
                    Install(installed, previousApp, AppPaths.DataRoot, Desktop, true);
                    form.DialogResult = DialogResult.OK;
                }
                catch (Exception error)
                {
                    MessageBox.Show(form, error.Message, ProductName, MessageBoxButtons.OK, MessageBoxIcon.Error);
                    installPath.Focus();
                }
            };
            cancel.Text = "取消";
            cancel.Location = new Point(404, 242);
            cancel.Size = install.Size;
            cancel.DialogResult = DialogResult.Cancel;

            form.Controls.AddRange(new Control[] { title, detail, pathLabel, installPath, browse, openWhenReady, install, cancel });
            form.AcceptButton = install;
            form.CancelButton = cancel;
            if (form.ShowDialog() != DialogResult.OK) return 0;
            MessageBox.Show("安装完成。桌面已创建「软考练习册」快捷方式。",
                ProductName, MessageBoxButtons.OK, MessageBoxIcon.Information);
            if (openWhenReady.Checked)
            {
                var startInfo = new ProcessStartInfo(Path.Combine(installed, LauncherFile));
                using (Process.Start(startInfo)) { }
            }
            return 0;
        }
    }

    private static bool SamePath(string left, string right)
    {
        return left != null && right != null && String.Equals(left.TrimEnd('\\'), right.TrimEnd('\\'),
            StringComparison.OrdinalIgnoreCase);
    }

    private static string ValidateInstallPath(string input, string dataRoot)
    {
        string path = input.Trim().Replace('/', '\\');
        if (path.Length < 4 || !Char.IsLetter(path[0]) || path[1] != ':' || path[2] != '\\' ||
            path.IndexOf(':', 2) >= 0)
            throw new ArgumentException("请输入本地驱动器上的完整文件夹路径，例如 D:\\软件\\软考练习册。");

        path = Path.GetFullPath(path).TrimEnd('\\');
        if (path.Length == 2 || File.Exists(path))
            throw new ArgumentException("请选择一个文件夹作为安装路径。");
        if ((SamePath(path, dataRoot) || path.StartsWith(dataRoot + "\\", StringComparison.OrdinalIgnoreCase)) &&
            !SamePath(path, AppPaths.WebDirectory(dataRoot)))
            throw new ArgumentException("请选择默认路径，或选择学习数据目录以外的路径。");
        return path;
    }

    private static bool IsOwned(string directory)
    {
        string marker = Path.Combine(directory, OwnerFile);
        return File.Exists(marker) && File.ReadAllText(marker) == OwnerId;
    }

    private static bool IsLegacy(string directory)
    {
        string maintenance = Path.Combine(directory, MaintenanceFile);
        return File.Exists(Path.Combine(directory, LauncherFile)) && File.Exists(maintenance) &&
            FileVersionInfo.GetVersionInfo(maintenance).ProductName == ProductName;
    }

    private static string ReadInstalledLocation()
    {
        using (RegistryKey key = Registry.CurrentUser.OpenSubKey(UninstallKey))
        {
            string location = key == null ? null : key.GetValue("InstallLocation") as string;
            if (!String.IsNullOrEmpty(location) && Path.IsPathRooted(location) && IsOwned(location))
                return location;
        }
        return IsLegacy(DefaultApp) ? DefaultApp : null;
    }

    private static void Install(string app, string previousApp, string dataRoot, string desktop, bool register)
    {
        using (var mutex = new System.Threading.Mutex(false, "Local\\RuankaoPracticeNotebookSetup"))
        {
            if (!Acquire(mutex)) throw new IOException("另一个安装或卸载程序正在运行，请稍后重试。");
            try { InstallFiles(app, register ? ReadInstalledLocation() : previousApp, dataRoot, desktop, register); }
            finally { mutex.ReleaseMutex(); }
        }
    }

    private static bool Acquire(System.Threading.Mutex mutex)
    {
        try { return mutex.WaitOne(0); }
        catch (System.Threading.AbandonedMutexException) { return true; }
    }

    private static void InstallFiles(string app, string previousApp, string dataRoot, string desktop, bool register)
    {
        string web = AppPaths.WebDirectory(dataRoot);
        string target = Path.Combine(app, LauncherFile);
        string shortcut = Path.Combine(desktop, ProductName + ".lnk");
        if (File.Exists(shortcut) && !OwnShortcut(shortcut, target) &&
            !OwnShortcut(shortcut, Path.Combine(previousApp ?? web, LauncherFile)))
            throw new IOException("桌面上已有同名快捷方式。请为已有快捷方式改名后重试。");

        var destinations = new List<KeyValuePair<string, string>>();
        foreach (string name in WebFiles)
            destinations.Add(new KeyValuePair<string, string>(name, web));
        destinations.Add(new KeyValuePair<string, string>(LauncherFile, app));
        destinations.Add(new KeyValuePair<string, string>(MaintenanceFile, app));
        destinations.Add(new KeyValuePair<string, string>(OwnerFile, app));
        if (!SamePath(app, web)) destinations.Add(new KeyValuePair<string, string>(OwnerFile, web));

        foreach (var item in destinations)
        {
            string path = Path.Combine(item.Value, item.Key);
            bool knownDirectory = IsOwned(item.Value) || (SamePath(item.Value, web) && IsLegacy(web));
            if (Directory.Exists(path) || (File.Exists(path) && !knownDirectory))
                throw new IOException("安装路径已有同名文件或文件夹，请更换安装路径。\n" + path);
        }

        string staging = Path.Combine(dataRoot, "Stage-" + Guid.NewGuid().ToString("N"));
        var repairs = new Stack<Action>();
        Directory.CreateDirectory(staging);
        try
        {
            using (Stream data = Assembly.GetExecutingAssembly().GetManifestResourceStream("AppPayload"))
            using (var zip = new ZipArchive(data, ZipArchiveMode.Read))
            {
                foreach (var item in destinations)
                {
                    string name = item.Key;
                    if (name == MaintenanceFile || name == OwnerFile) continue;
                    var entry = zip.GetEntry(name);
                    if (entry == null || entry.Length == 0) throw new IOException("安装包不完整：" + name);
                    using (Stream source = entry.Open())
                    using (Stream destination = File.Create(Path.Combine(staging, name)))
                        source.CopyTo(destination);
                }
            }
            File.Copy(SetupFile, Path.Combine(staging, MaintenanceFile));
            File.WriteAllText(Path.Combine(staging, OwnerFile), OwnerId);
            foreach (var item in destinations)
            {
                Directory.CreateDirectory(item.Value);
                string destination = Path.Combine(item.Value, item.Key);
                BackUp(destination, staging, repairs);
                File.Copy(Path.Combine(staging, item.Key), destination, true);
            }
            Directory.CreateDirectory(desktop);
            BackUp(shortcut, staging, repairs);
            CreateShortcut(shortcut, target);
            if (register) RegisterUninstall(app);
        }
        catch
        {
            bool restored = true;
            while (repairs.Count != 0)
            {
                try { repairs.Pop()(); }
                catch (IOException) { restored = false; }
                catch (UnauthorizedAccessException) { restored = false; }
            }
            if (!restored) throw new IOException("安装失败，部分原文件无法恢复。请关闭软考练习册后重新安装。");
            throw;
        }
        finally
        {
            TryDeleteDirectory(staging);
        }

        if (previousApp != null && !SamePath(previousApp, app))
        {
            try { RemoveProgram(previousApp, web); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    private static void BackUp(string path, string staging, Stack<Action> repairs)
    {
        if (!File.Exists(path))
        {
            repairs.Push(() => File.Delete(path));
            return;
        }
        string backup = Path.Combine(staging, "Backup-" + repairs.Count);
        File.Copy(path, backup);
        repairs.Push(() => File.Copy(backup, path, true));
    }

    private static void RegisterUninstall(string app)
    {
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            key.SetValue("DisplayName", ProductName);
            key.SetValue("DisplayVersion", "1.2.0");
            key.SetValue("InstallLocation", app);
            key.SetValue("DisplayIcon", Path.Combine(app, LauncherFile) + ",0");
            key.SetValue("UninstallString", "\"" + Path.Combine(app, MaintenanceFile) + "\" --uninstall");
            key.SetValue("NoModify", 1);
            key.SetValue("NoRepair", 1);
        }
    }

    private static int StartUninstall()
    {
        if (MessageBox.Show("卸载软考练习册？本机学习记录会保留。", ProductName,
            MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 0;

        string worker = Path.Combine(Path.GetTempPath(), "RuankaoUninstall-" + Guid.NewGuid().ToString("N") + ".exe");
        File.Copy(SetupFile, worker);
        using (Process current = Process.GetCurrentProcess())
        using (Process.Start(new ProcessStartInfo(worker, "--uninstall-worker " + current.Id) { UseShellExecute = false })) { }
        return 0;
    }

    private static void Remove(string app, string dataRoot, string desktop, bool register)
    {
        using (var mutex = new System.Threading.Mutex(false, "Local\\RuankaoPracticeNotebookSetup"))
        {
            if (!Acquire(mutex)) throw new IOException("另一个安装或卸载程序正在运行，请稍后重试。");
            try
            {
                string shortcut = Path.Combine(desktop, ProductName + ".lnk");
                string web = AppPaths.WebDirectory(dataRoot);
                bool removeWeb = IsOwned(web) || IsLegacy(web);
                RemoveProgram(app, web);
                if (removeWeb)
                {
                    foreach (string file in WebFiles) File.Delete(Path.Combine(web, file));
                    File.Delete(Path.Combine(web, OwnerFile));
                    DeleteIfEmpty(web);
                }
                if (OwnShortcut(shortcut, Path.Combine(app, LauncherFile))) File.Delete(shortcut);
                if (register) Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
            }
            finally { mutex.ReleaseMutex(); }
        }
    }

    private static void RemoveProgram(string app, string web)
    {
        bool sharesWeb = SamePath(app, web);
        if (!IsOwned(app) && !(sharesWeb && IsLegacy(app))) return;
        File.Delete(Path.Combine(app, LauncherFile));
        File.Delete(Path.Combine(app, MaintenanceFile));
        if (!sharesWeb)
        {
            File.Delete(Path.Combine(app, OwnerFile));
            DeleteIfEmpty(app);
        }
    }

    private static void DeleteIfEmpty(string directory)
    {
        if (!Directory.Exists(directory)) return;
        using (var entries = Directory.EnumerateFileSystemEntries(directory).GetEnumerator())
            if (entries.MoveNext()) return;
        Directory.Delete(directory);
    }

    private static void CreateShortcut(string path, string target)
    {
        WithShortcut(path, link =>
        {
            link.TargetPath = target;
            link.WorkingDirectory = Path.GetDirectoryName(target);
            link.Description = "打开软考练习册";
            link.IconLocation = target + ",0";
            link.Save();
            return true;
        });
    }

    private static bool OwnShortcut(string path, string target)
    {
        return File.Exists(path) && WithShortcut(path,
            link => String.Equals((string)link.TargetPath, target, StringComparison.OrdinalIgnoreCase));
    }

    private static T WithShortcut<T>(string path, Func<dynamic, T> action)
    {
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic shortcut = null;
        try
        {
            shortcut = shell.CreateShortcut(path);
            return action(shortcut);
        }
        finally
        {
            if (shortcut != null) Marshal.FinalReleaseComObject(shortcut);
            Marshal.FinalReleaseComObject(shell);
        }
    }

    private static void TryDeleteDirectory(string path)
    {
        try { if (Directory.Exists(path)) Directory.Delete(path, true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

#if TEST_BUILD
    private static void TestInstall(string root)
    {
        string desktop = Path.Combine(root, "模拟桌面");
        string data = Path.Combine(root, "应用数据");
        string web = AppPaths.WebDirectory(data);
        string browserProfile = AppPaths.Profile(data);
        string page = AppPaths.Page(data);
        string shortcut = Path.Combine(desktop, ProductName + ".lnk");
        Install(web, null, data, desktop, false);
        File.Delete(Path.Combine(web, OwnerFile));
        Directory.CreateDirectory(browserProfile);
        string records = Path.Combine(browserProfile, "retained.txt");
        File.WriteAllText(records, "learning records");
        if (!IsLegacy(web)) throw new Exception("The legacy install fixture is invalid.");

        string custom = ValidateInstallPath(Path.Combine(root, "软件目录", "软考练习册 实例") + "\\", data);
        Directory.CreateDirectory(custom);
        string other = Path.Combine(custom, "personal.txt");
        File.WriteAllText(other, "keep");
        string target = Path.Combine(custom, LauncherFile);
        File.WriteAllText(target, "unrelated executable");
        try
        {
            Install(custom, web, data, desktop, false);
            throw new Exception("An unrelated file was overwritten.");
        }
        catch (IOException)
        {
            if (File.ReadAllText(target) != "unrelated executable")
                throw new Exception("The conflict check changed an unrelated file.");
        }
        File.Delete(target);

        Install(custom, web, data, desktop, false);
        if (!OwnShortcut(shortcut, target) || !File.Exists(page) || !File.Exists(records) ||
            File.Exists(Path.Combine(web, LauncherFile)) || !File.Exists(Path.Combine(custom, MaintenanceFile)))
            throw new Exception("Migration did not keep the launcher, shortcut, or data in the expected location.");

        Install(custom, custom, data, desktop, false);
        if (!OwnShortcut(shortcut, target) || File.ReadAllText(records) != "learning records")
            throw new Exception("Repair lost the shortcut or study records.");
        Remove(custom, data, desktop, false);
        if (File.Exists(target) || File.Exists(shortcut) || File.Exists(page) ||
            File.ReadAllText(records) != "learning records" || File.ReadAllText(other) != "keep")
            throw new Exception("Uninstall did not preserve unrelated files or study records.");

        try
        {
            ValidateInstallPath(browserProfile, data);
            throw new Exception("The browser profile was accepted as an install location.");
        }
        catch (ArgumentException) { }
    }
#endif
}
