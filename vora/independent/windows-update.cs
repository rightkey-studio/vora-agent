// Runs from the update directory so NSIS can replace every file under the application directory.
using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;

internal static class WindowsUpdate
{
    private static void Install(string path, string sha256)
    {
        // Deny writes and renames between checking the signed digest and running the installer.
        using (var file = File.OpenRead(path))
        using (var hash = SHA256.Create())
        {
            var digest = BitConverter.ToString(hash.ComputeHash(file)).Replace("-", "");
            if (!String.Equals(digest, sha256, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("checksum-mismatch");

            var setup = new ProcessStartInfo(path, "/S /currentuser --updated") { UseShellExecute = false };
            using (var installer = Process.Start(setup))
            {
                installer.WaitForExit();
                if (installer.ExitCode != 0) throw new IOException("nsis-exit-" + installer.ExitCode);
            }
        }
    }

    private static int Report(string path, Exception error)
    {
        try { File.WriteAllText(path, error.Message); }
        catch (IOException) { return 4; }
        catch (UnauthorizedAccessException) { return 4; }
        return 5;
    }

    private static int Main(string[] args)
    {
        if (args.Length != 5) return 1;
        string app = args[1], errorPath = args[4];
        try
        {
            using (var parent = Process.GetProcessById(Int32.Parse(args[0])))
            {
                // Acquire a handle before the desktop may exit and its PID may be reused.
                if (parent.Handle == IntPtr.Zero) return 2;
                using (var ready = Console.OpenStandardOutput()) ready.WriteByte(1);
                if (!parent.WaitForExit(60000)) return 3;
            }
            int result = 0;
            try { Install(args[2], args[3]); }
            catch (Exception error) { result = Report(errorPath, error); }

            // A failed install may leave the previous version intact. Its journal prevents a retry loop.
            if (result != 0 && !File.Exists(app)) return result;
            Process.Start(new ProcessStartInfo(app) {
                UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(app)
            }).Dispose();
            return result;
        }
        catch (Exception error)
        {
            return Report(errorPath, error);
        }
    }
}
