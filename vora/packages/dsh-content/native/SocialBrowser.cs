// Windows x64 connection window. Only the parent process can issue commands.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

sealed class SocialBrowser : Form
{
    const string Protocol = "dsh-social-browser/1";
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
    readonly StreamWriter output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
    // WebView2 observes WM_CLOSE before FormClosing. Attach after the controller so it
    // never receives a user close while the host still owns the page.
    sealed class CloseHandler : NativeWindow
    {
        readonly SocialBrowser window;
        public CloseHandler(SocialBrowser window)
        {
            this.window = window;
            AssignHandle(window.Handle);
        }
        protected override void WndProc(ref Message message)
        {
            const int WM_CLOSE = 0x0010;
            if (message.Msg != WM_CLOSE) { base.WndProc(ref message); return; }
            window.Hide();
            window.Emit(new { protocol = Protocol, type = "hidden" });
        }
    }

    CloseHandler closeHandler;
    CoreWebView2Controller controller;
    CoreWebView2 web;
    TaskCompletionSource<string> navigation;
    bool stopping;

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        using (var window = new SocialBrowser())
        {
            window.BeginRead();
            Application.Run();
        }
    }

    void BeginRead()
    {
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(960, 720);
        MinimumSize = new Size(480, 480);
        Resize += (_, e) => { if (controller != null) controller.Bounds = ClientRectangle; };
        Move += (_, e) => controller?.NotifyParentWindowPositionChanged();
        Activated += (_, e) => controller?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
        // Create a hidden HWND before starting the STA message loop.
        var handle = Handle;
        BeginInvoke(new Action(ReadCommands));
    }

    void Emit(object message)
    {
        if (stopping) return;
        try { output.WriteLine(json.Serialize(message)); }
        catch (IOException) { Stop(); }
    }

    void Stop()
    {
        if (stopping) return;
        stopping = true;
        closeHandler?.ReleaseHandle();
        controller?.Close();
        controller = null;
        Application.ExitThread();
    }

    async void ReadCommands()
    {
        Emit(new { protocol = Protocol, type = "hello" });
        using (var input = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8))
        {
            try {
                string line;
                while (!stopping && (line = await input.ReadLineAsync()) != null)
                    Dispatch(json.Deserialize<Dictionary<string, object>>(line));
            } catch (IOException) {
                // The host closed the pipe during shutdown.
            } finally { Stop(); }
        }
    }

    // A second evaluation can cancel a pending page request, so never serialize these awaits.
    async void Dispatch(Dictionary<string, object> command)
    {
        var id = command["id"];
        try {
            object result;
            switch ((string)command["op"])
            {
                case "open":
                    Text = (string)command["title"];
                    await OpenBrowser((string)command["profile"]);
                    result = true;
                    break;
                case "goto":
                    var url = (string)command["url"];
                    if (!Allowed(url)) throw new InvalidOperationException("invalid url");
                    if (navigation != null) throw new InvalidOperationException("navigation in progress");
                    navigation = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
                    try {
                        web.Navigate(url);
                        result = await navigation.Task;
                    } finally { navigation = null; }
                    break;
                case "evaluate":
                    result = await Evaluate((string)command["source"], (string)command["argument"]);
                    break;
                case "visible":
                    if ((bool)command["visible"]) {
                        WindowState = FormWindowState.Normal;
                        Show();
                        Activate();
                    } else Hide();
                    result = new { onScreen = Visible };
                    break;
                default: throw new InvalidOperationException("unknown operation");
            }
            Emit(new { protocol = Protocol, id, ok = true, value = result });
        } catch (Exception error) {
            Emit(new { protocol = Protocol, id, ok = false, error = error is WebView2RuntimeNotFoundException ? "runtime-missing" : error.Message });
        }
    }

    static bool Allowed(string url)
    {
        return Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == "https" && uri.IsDefaultPort
            && (uri.Host == "www.douyin.com" || uri.Host == "www.xiaohongshu.com");
    }

    async Task OpenBrowser(string profile)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(AppDomain.CurrentDomain.BaseDirectory);
        var environment = await CoreWebView2Environment.CreateAsync(null, profile);
        controller = await environment.CreateCoreWebView2ControllerAsync(Handle);
        closeHandler = new CloseHandler(this);
        controller.Bounds = ClientRectangle;
        controller.IsVisible = true;
        web = controller.CoreWebView2;
        web.Settings.AreHostObjectsAllowed = false;
        web.Settings.IsWebMessageEnabled = false;
        web.Settings.AreDevToolsEnabled = false;
        web.Settings.AreDefaultScriptDialogsEnabled = false;
        web.Settings.AreDefaultContextMenusEnabled = false;
        web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        web.NewWindowRequested += (_, e) => e.Handled = true;
        web.DownloadStarting += (_, e) => e.Cancel = true;
        web.LaunchingExternalUriScheme += (_, e) => e.Cancel = true;
        web.NavigationStarting += (_, e) => { if (!Allowed(e.Uri)) e.Cancel = true; };
        web.SourceChanged += (_, e) => Emit(new { protocol = Protocol, type = "url", url = web.Source });
        web.NavigationCompleted += (_, e) => {
            if (e.IsSuccess) navigation?.TrySetResult(web.Source);
            else if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                navigation?.TrySetException(new IOException(e.WebErrorStatus.ToString()));
        };
        web.ProcessFailed += (_, e) => {
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) {
                Emit(new { protocol = Protocol, type = "terminated" });
                BeginInvoke(new Action(Stop));
            }
        };
    }

    // ExecuteScriptAsync doesn't await promises. Use a per-call slot in the current document,
    // without exposing a native message handler to remote pages or their frames.
    async Task<string> Evaluate(string source, string argument)
    {
        string key = "window.__vora_" + Guid.NewGuid().ToString("N");
        string start = "(()=>{const slot=" + key + "={}; (async()=>(" + source + ")(JSON.parse(" +
            json.Serialize(argument) + ")))().then(v=>slot.value=JSON.stringify(v===undefined?null:v))" +
            ".catch(e=>slot.error=String(e)); return true})()";
        if (await web.ExecuteScriptAsync(start) != "true") throw new IOException("page changed");
        string read = "(()=>{const slot=" + key + ";if(!slot)return 'changed';" +
            "if(!slot.value&&!slot.error)return null;delete " + key + ";return slot.error?'!'+slot.error:'='+slot.value})()";
        var deadline = DateTime.UtcNow.AddSeconds(55);
        while (DateTime.UtcNow < deadline) {
            var reply = json.Deserialize<string>(await web.ExecuteScriptAsync(read));
            if (reply == null) { await Task.Delay(40); continue; }
            if (reply == "changed") throw new IOException("page changed");
            if (reply.StartsWith("!")) throw new IOException(reply.Substring(1));
            return reply.Substring(1);
        }
        await web.ExecuteScriptAsync("delete " + key);
        throw new TimeoutException("page evaluation timed out");
    }
}
