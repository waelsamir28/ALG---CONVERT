using System.Diagnostics;
using System.Collections.Concurrent;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

namespace AlgConvert;

internal sealed class Dashboard : Window
{
    readonly Files files = new();
    readonly Engines engines;
    readonly WatchService watcher;
    readonly WebView2 browser = new();
    readonly TaskCompletionSource ready = new(TaskCreationOptions.RunContinuationsAsynchronously);
    readonly Dictionary<string, TaskCompletionSource<Reply>> batches = new();
    readonly ConcurrentDictionary<string,CancellationTokenSource> engineTasks = new();
    readonly Forms.NotifyIcon? tray;
    readonly Donut? wheel;
    readonly ProgressToastWindow progressToast;
    readonly Launch startup;
    readonly HashSet<string> activeFolders=new(StringComparer.OrdinalIgnoreCase);
    readonly bool cli;
    bool exit,runInTray=true,notifications=true,initializing;
    WindowState previous;
    CoreWebView2 Core => browser.CoreWebView2;

    public Dashboard(Launch request)
    {
        startup = request; cli = startup.To != null;
        Title = "ALG-CONVERT"; Width = 1290; Height = 900; MinWidth = 700; MinHeight = 530;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        var icon = Path.Combine(AppContext.BaseDirectory,"App.ico");
        Icon = BitmapFrame.Create(new Uri(icon));
        Content = browser;
        progressToast=new ProgressToastWindow(id=>Post(new {kind="progressDismiss",id}));
        // WPF cannot show a maximized window without activating it. The background
        // host needs a normal window for WebView2 initialization, then hides it.
        ShowActivated = ShowInTaskbar = !cli && !request.Tray && !request.Wheel;
        if (ShowActivated) WindowState = WindowState.Maximized;
        else Opacity = 0;
        engines = new Engines(files, cli, Notice);
        watcher = new WatchService(Dispatcher, Watch, Notice);
        if (!cli)
        {
            var menu = new Forms.ContextMenuStrip {RightToLeft = Forms.RightToLeft.Yes};
            menu.Items.Add("فتح ALG-CONVERT", null, (_,_) => Restore());
            menu.Items.Add("خروج", null, (_,_) => Shutdown(0));
            tray = new Forms.NotifyIcon {Text = Title, Icon = new System.Drawing.Icon(icon), Visible = true, ContextMenuStrip = menu};
            tray.DoubleClick += (_,_) => Restore();
            wheel = new Donut(DropFiles, DropLink);
        }
        Loaded+=(_,_)=>Initialize();
        Closing += (_, args) => {
            if (!exit && !cli && runInTray) { args.Cancel = true; Hide(); }
            else if (!exit) { exit = true; Application.Current.Shutdown(); }
        };
        Closed += (_, _) => {
            if (tray != null) { tray.Visible = false; tray.Dispose(); }
            watcher.Dispose();wheel?.Dispose();progressToast.Close();browser.Dispose();files.Dispose();
        };
    }
    public void InitializeHidden()
    {
        // Keep the host invisible and non-activating, but let WPF load its visual tree
        // before WebView2 creates a controller for it.
        Show();
        Initialize();
    }
    async void Initialize()
    {
        if(initializing)return;
        initializing=true;
        try
        {
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data,"WebView2"),
                new CoreWebView2EnvironmentOptions("--disable-background-networking --disable-component-update --disable-background-timer-throttling"));
            await browser.EnsureCoreWebView2Async(environment);
            Core.Settings.AreDevToolsEnabled = false;
            Core.Settings.AreDefaultContextMenusEnabled = false;
            Core.Settings.IsStatusBarEnabled = false;
            Core.Settings.IsPasswordAutosaveEnabled = false;
            Core.Settings.IsGeneralAutofillEnabled = false;
            Core.Settings.AreHostObjectsAllowed = false;
            Core.Settings.IsZoomControlEnabled = false;
            Core.NewWindowRequested += (_, e) => e.Handled = true;
            Core.NavigationStarting += (_, e) => e.Cancel = e.Uri != Files.Origin + "/index.html";
            Core.NavigationCompleted += (_, e) => {
                if (!e.IsSuccess) ready.TrySetException(new InvalidDataException("تعذّر تحميل واجهة التطبيق المحلية."));
            };
            Core.WebMessageReceived += Receive;
            files.Connect(Core);
            Core.Navigate(Files.Origin + "/index.html");
            var reply = await LaunchAsync(startup);
            if (cli)
            {
                if (!string.IsNullOrWhiteSpace(reply.Message)) Console.Error.WriteLine(reply.Message);
                Shutdown(reply.Code);
            }
        }
        catch (Exception e)
        {
            if (cli) Console.Error.WriteLine(e.Message);
            else MessageBox.Show("تأكد من وجود ملفات التطبيق و Microsoft Edge WebView2 Runtime.\n" + e.Message, Title, MessageBoxButton.OK, MessageBoxImage.Error);
            Shutdown(1);
        }
    }

    void Shutdown(int code) {exit = true; Application.Current.Shutdown(code);}
    void Restore()
    {
        if (!ShowActivated) { ShowActivated = true; WindowState = WindowState.Maximized; }
        ShowInTaskbar = true; Opacity = 1; Show();progressToast.Dismiss();
        if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
        Activate(); browser.Focus();
    }
    bool Fullscreen()
    {
        if (WindowStyle == WindowStyle.None)
        {
            WindowState = WindowState.Normal; WindowStyle = WindowStyle.SingleBorderWindow;
            ResizeMode = ResizeMode.CanResize; WindowState = previous; return false;
        }
        previous = WindowState; WindowState = WindowState.Normal;
        WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; WindowState = WindowState.Maximized;
        return true;
    }
    void Post(object payload) => Core.PostWebMessageAsJson(JsonSerializer.Serialize(payload, Util.Json));
    void Notice(string text)
    {
        if((!IsVisible||Opacity<.01)&&tray!=null)tray.ShowBalloonTip(3200,Title,text,Forms.ToolTipIcon.Info);
        else Post(new {kind="notice",text});
    }
    public async Task<Reply> LaunchAsync(Launch launch)
    {
        await ready.Task.WaitAsync(TimeSpan.FromSeconds(45));
        if (launch.Wheel)
        {
            if(wheel?.ShowContextWheel(launch.Files)==true)return new Reply(0,null);
            const string error="تعذّر فتح القائمة الدائرية. أُبقيت النافذة الرئيسية مخفية؛ افتح التطبيق من شريط المهام للمحاولة مجددًا.";
            Notice(error);
            return new Reply(1,error);
        }
        if (launch.Tray || cli) Hide();
        if (launch.To == null)
        {
            if (!launch.Tray) Restore();
            if (launch.Files.Length != 0) Post(new {kind="files", files=launch.Files.Select(p => files.Register(p)).ToArray()});
            return new Reply(0,null);
        }
        if (!files.Allowed.Contains(launch.To)) return new Reply(2,"Unsupported output: " + launch.To);
        return await ConvertFiles(launch.Files, new Choice(launch.To, launch.To));
    }
    async Task<Reply> ConvertFiles(string[] paths, Choice choice, bool watch = false, bool radial = false)
    {
        var id = Util.Token();
        var completion = new TaskCompletionSource<Reply>(TaskCreationOptions.RunContinuationsAsynchronously);
        batches.Add(id,completion);
        try
        {
            var list = paths.Where(File.Exists).Select(p => files.Register(p,watch:watch)).ToArray();
            if (list.Length == 0) return new Reply(1,"لا توجد ملفات متاحة.");
            Post(new {kind="files",files=list,batch=id,watch,radial,target=choice.Target,tool=choice.Tool,preset=choice.Preset});
            return await completion.Task;
        }
        finally {batches.Remove(id);}
    }
    async void Watch(string path, string to)
    {
        if (wheel == null || !wheel.Supports(path,to)) return;
        try {
            var reply = await ConvertFiles([path],new Choice(to,to),true);
            if (reply.Code != 0) Notice(reply.Message!);
        } catch (Exception e) { Notice(e.Message); }
    }
    async void DropFiles(string[] paths, Choice? choice)
    {
        await Dispatcher.Yield();
        try
        {
            if (choice == null || choice.Tool == "convert" && string.IsNullOrEmpty(choice.Target))
            {
                await LaunchAsync(new Launch(paths,null,false)); return;
            }
            if (choice.Tool is "merge" or "split" or "pdfImages") Restore();
            var reply=await ConvertFiles(paths,choice,radial:true);
            if(reply.Code!=0)Notice(reply.Message??"تعذّر إتمام التحويل.");
        } catch (Exception e) {Notice(e.Message);}
    }
    void DropLink(string text, Choice? choice)
    {
        Restore(); Post(new {kind="link",text,target=choice?.Target,tool=choice?.Tool,preset=choice?.Preset});
    }

    NativeFile[] Pick(bool folder)
    {
        IEnumerable<string> paths;
        if (folder)
        {
            var picker = new OpenFolderDialog {Title="اختيار مجلد الملفات"};
            if (picker.ShowDialog(this) != true) return [];
            paths = Directory.EnumerateFiles(picker.FolderName, "*", new EnumerationOptions {RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint | FileAttributes.System});
        }
        else
        {
            var picker = new OpenFileDialog {Title="اختيار الملفات", Multiselect=true, CheckFileExists=true};
            if (picker.ShowDialog(this) != true) return [];
            paths = picker.FileNames;
        }
        return paths.Select(p => files.Register(p)).ToArray();
    }
    string Folder()
    {
        var dialog = new OpenFolderDialog {Title="اختيار المجلد"};
        return dialog.ShowDialog(this) == true ? dialog.FolderName : "";
    }
    static void Reveal(string path)
    {
        if (!File.Exists(path) || !Path.IsPathFullyQualified(path) || path.Contains('"')) throw new FileNotFoundException("لم يعد الملف موجودًا في موقعه.");
        Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"), $"/select,\"{path}\"") {UseShellExecute=false});
    }
    void Configure(JsonElement input)
    {
        var prefs = input.GetProperty("settings");
        files.Allowed=input.GetProperty("outputChoices").Deserialize<HashSet<string>>()!;
        runInTray=prefs.Flag("tray");notifications=prefs.Flag("notifications");
        files.Overwrite = prefs.Flag("overwrite"); files.KeepDates = prefs.Flag("keepDates");
        files.Folder = prefs.Text("folder");
        wheel?.Configure(input);
    }
    async void Receive(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != Files.Origin + "/index.html") return;
        using var doc = JsonDocument.Parse(args.WebMessageAsJson);
        var data = doc.RootElement;
        string id = data.Text("id"), action = data.Text("action");
        object? value = null;
        try
        {
            switch (action)
            {
                case "settings": Configure(data); break;
                case "ready": ready.TrySetResult(); break;
                case "activityProgress":
                case "activityState":
                    if(tray!=null&&(!IsVisible||Opacity<.01))progressToast.Update(data);
                    else progressToast.Dismiss();
                    break;
                case "notify": if (notifications && tray != null) tray.ShowBalloonTip(3500,Title,data.Text("text"),Forms.ToolTipIcon.Info); break;
                case "completed":
                    string error = data.Text("error");
                    if (batches.TryGetValue(data.Text("batch"),out var batch)) batch.TrySetResult(error.Length == 0 ? new Reply(0,null) : new Reply(1,error));
                    break;
                case "dropped":
                    value = args.AdditionalObjects.Select(obj => {
                        var path = obj switch { FileInfo f => f.FullName, CoreWebView2File f => f.Path, _ => "" };
                        return File.Exists(path) ? files.Register(path).Token : "";
                    }).ToArray();
                    break;
                case "pick": await Dispatcher.Yield(); value = Pick(data.Flag("folder")); break;
                case "folder": await Dispatcher.Yield(); value = Folder(); break;
                case "fullscreen": value = Fullscreen(); break;
                case "reveal": Reveal(data.Text("path")); break;
                case "undo": await files.Undo(data.Text("token")); break;
                case "discardUndo": files.DiscardUndo(data.Text("token")); break;
                case "rename": value = files.Rename(data.Text("token"),data.Text("name")); break;
                case "openReleases": Process.Start(new ProcessStartInfo("https://github.com/waelsamir28/ALG---CONVERT/releases") {UseShellExecute=true}); break;
                case "reserve": value = files.Reserve(data); break;
                case "commit": value = await files.Commit(data); break;
                case "watch":
                    if (!cli)
                    {
                        var folders = data.GetProperty("folders");
                        var set = folders.EnumerateArray().Where(f => f.Flag("active")).Select(f => f.Text("name") + "|" + f.Text("target")).ToArray();
                        if (activeFolders.SetEquals(set)) break;
                        watcher.Configure(folders); activeFolders.Clear(); activeFolders.UnionWith(set);
                    }
                    break;
                case "engine":
                    using (var cancellation = new CancellationTokenSource())
                    {
                        if (!engineTasks.TryAdd(id,cancellation)) throw new InvalidOperationException("تكررت هوية العملية.");
                        try
                        {
                            await Dispatcher.Yield();
                            value=await engines.Run(data,cancellation.Token);
                        }
                        finally {engineTasks.TryRemove(id,out _);}
                    }
                    break;
                case "cancelEngine": if (engineTasks.TryGetValue(data.Text("requestId"),out var active)) active.Cancel(); break;
                case "engineStatus": value = engines.Status(); break;
                case "prepare":
                    await Dispatcher.Yield();
                    if (data.Text("engine") == "whisper") await engines.PrepareWhisper();
                    else await engines.Prepare(data.Text("engine") == "office");
                    value = engines.Status();
                    break;
                case "url": value = await engines.Link(data.Text("url")); break;
                default: throw new ArgumentException("أمر غير مدعوم.");
            }
            if(id.Length>0&&action is not ("activityProgress" or "activityState"))Post(new {id,value});
        }
        catch (Exception e)
        {
            if (id.Length > 0) Post(new {id,error=e.Message});
            else Notice(e.Message);
        }
    }
}