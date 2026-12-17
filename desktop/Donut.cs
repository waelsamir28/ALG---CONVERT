using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Forms = System.Windows.Forms;

namespace AlgConvert;

internal record Choice(string Label, string? Target = null, string Tool = "convert", string? Preset = null);
internal record Pin(string Id, string Title, string Target, string Tool = "convert", string InputGroup = "");
internal record WheelProfile(string Id, string Name, string[] Groups, string[] FormatOrder, string[] Actions, bool Enabled);

// A transparent WPF OLE drop target for Explorer drag-and-drop, with a click-select mode for the context menu.
internal sealed class Donut : Window, IDisposable
{
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern nint GetWindowLongPtrW(nint hwnd,int index);
    [DllImport("user32.dll")] static extern nint SetWindowLongPtrW(nint hwnd,int index,nint value);
    static bool Down(int key) => (GetAsyncKeyState(key) & 0x8000) != 0;
    const int Ctrl=0x11,Alt=0x12,Shift=0x10,Tab=9,Escape=27,LeftButton=0x01,RightButton=0x02;
    const int ExtendedStyle=-20,NoActivate=0x08000000,ToolWindow=0x00000080;
    readonly Viewbox view=new() {IsHitTestVisible=false};
    WheelDesign? design;
    readonly DispatcherTimer timer = new() { Interval = TimeSpan.FromMilliseconds(75) };
    readonly Action<string[],Choice?> open;
    readonly Action<string,Choice?> link;
    Dictionary<string,string[]> formats = new(), actions = new();
    Dictionary<string,string> formatGroups = new();
    WheelProfile[] profiles = [];
    Pin[] pins = [];
    Choice[] sectors = [];
    string[] files = [];
    string? url;
    int shortcut=Ctrl,chosen=-1;
    bool more,tabWasDown,blocked,clickMode,radialEnabled,leftWasDown,rightWasDown;
    System.Drawing.Point? start;
    string[] types = [];
    static readonly Dictionary<string,string> ToolNames = new() {
        ["upscale"]="تكبير", ["word"]="Word", ["transcribe"]="نص صوتي", ["rename"]="تسمية", ["data"]="بيانات", ["subtitle"]="ترجمة", ["model"]="3D",
        ["compress"]="ضغط", ["cutout"]="تفريغ", ["rotate"]="تدوير", ["merge"]="دمج صور", ["pdfImages"]="استخراج صور", ["split"]="تقسيم PDF", ["ocr"]="OCR", ["audio"]="صوت",
        ["frame"]="لقطة", ["long"]="صورة", ["number"]="ترقيم", ["archive"]="ZIP"
    };

    public Donut(Action<string[],Choice?> select, Action<string,Choice?> fromLink)
    {
        open = select; link = fromLink;
        Width = Height = 360; WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize;
        ShowInTaskbar = ShowActivated = false; Topmost = AllowsTransparency = AllowDrop = true;
        Background=new SolidColorBrush(Color.FromArgb(1,0,0,0));Content=view;
        PreviewDragEnter+=Enter;PreviewDragOver+=Over;PreviewDrop+=Accept;
        PreviewMouseMove+=ClickMove;PreviewMouseDown+=ClickWheel;PreviewKeyDown+=HandleWheelKeyDown;
        SourceInitialized+=(_,_)=>{
            var hwnd=new WindowInteropHelper(this).Handle;
            var style=GetWindowLongPtrW(hwnd,ExtendedStyle);
            SetWindowLongPtrW(hwnd,ExtendedStyle,style|(nint)NoActivate|(nint)ToolWindow);
        };
        timer.Tick+=Tick;
    }
    public void Configure(JsonElement data)
    {
        var prefs = data.GetProperty("settings");
        shortcut = prefs.Text("shortcut") switch {"Alt"=>Alt,"Shift"=>Shift,_=>Ctrl};
        formats = data.GetProperty("formats").Deserialize<Dictionary<string,string[]>>()!;
        actions = data.GetProperty("actions").Deserialize<Dictionary<string,string[]>>()!;
        if (data.TryGetProperty("formatGroups",out var groupData)) formatGroups = groupData.Deserialize<Dictionary<string,string>>(Util.Json) ?? new();
        if (data.TryGetProperty("settings",out var settingsData) && settingsData.TryGetProperty("wheelProfiles",out var profileData))
            profiles = profileData.Deserialize<WheelProfile[]>(Util.Json) ?? [];
        else profiles = [];
        pins = data.GetProperty("presets").Deserialize<Pin[]>(Util.Json)!;
        design = new WheelDesign(data);
        SizeWindow(8);
        radialEnabled=prefs.Flag("radial");
        timer.IsEnabled=radialEnabled;
        if (!timer.IsEnabled) Dismiss();
        else if (IsVisible) LayoutWheel();
    }
    void SizeWindow(int count)
    {
        if (design == null) return;
        var width=Math.Clamp(design.Style.Size,280,440);
        Width=width;
        if (design.Style.Mode.Equals("glass",StringComparison.OrdinalIgnoreCase))
        {
            var columns=Math.Clamp(design.Style.Columns,1,4);
            var rows=Math.Max(1,(count+columns-1)/columns);
            var gap=Math.Clamp(design.Style.Gap,0,14);
            var buttonHeight=Math.Clamp(design.Style.ButtonHeight,48,88);
            Height=86+rows*buttonHeight+Math.Max(0,rows-1)*gap;
        }
        else Height=width;
    }
    public bool Supports(string path, string to) => formats.TryGetValue(Util.Ext(path),out var choices) && choices.Contains(to);
    public bool ShowContextWheel(string[] paths)
    {
        if (design == null || paths.Length == 0) return false;
        files = paths.Where(File.Exists).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        if (files.Length == 0) return false;
        url = null;
        types = files.Select(Util.Ext).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var allPdf = types.Length > 0 && types.All(ext => ext.Equals("pdf",StringComparison.OrdinalIgnoreCase));
        var allImages = types.Length > 0 && types.All(ext => formatGroups.GetValueOrDefault(ext) == "image");
        more = allPdf || (files.Length > 1 && allImages);
        clickMode=true;blocked=false;tabWasDown=false;
        leftWasDown=Down(LeftButton);rightWasDown=Down(RightButton);
        LayoutWheel();
        if(view.Child==null||sectors.Length==0){Dismiss();return false;}
        EnablePointer(true);view.UpdateLayout();

        ShowActivated=false;
        var hwnd=new WindowInteropHelper(this).EnsureHandle();
        var transform=HwndSource.FromHwnd(hwnd)?.CompositionTarget?.TransformFromDevice??Matrix.Identity;
        var cursor=Forms.Cursor.Position;
        var center=transform.Transform(new Point(cursor.X,cursor.Y));
        var area=Forms.Screen.FromPoint(cursor).WorkingArea;
        var topLeft=transform.Transform(new Point(area.Left,area.Top));
        var bottomRight=transform.Transform(new Point(area.Right,area.Bottom));
        SizeWindow(sectors.Length);
        Width=Math.Min(Width,bottomRight.X-topLeft.X);
        Height=Math.Min(Height,bottomRight.Y-topLeft.Y);
        Left=Math.Clamp(center.X-Width/2,topLeft.X,Math.Max(topLeft.X,bottomRight.X-Width));
        Top=Math.Clamp(center.Y-Height/2,topLeft.Y,Math.Max(topLeft.Y,bottomRight.Y-Height));
        timer.Interval=TimeSpan.FromMilliseconds(45);timer.IsEnabled=true;
        if(!IsVisible)Show();
        return true;
    }
    void EnablePointer(bool enabled)
    {
        view.IsHitTestVisible = enabled;
        if (view.Child is WheelFace circle)
        {
            circle.IsHitTestVisible = enabled;
            circle.Background = Brushes.Transparent;
        }
        else if (view.Child is GlassWheelFace glass)
        {
            glass.IsHitTestVisible = enabled;
            glass.Background = Brushes.Transparent;
        }
    }
    void ClickMove(object sender, MouseEventArgs e)
    {
        if (!clickMode) return;
        if (view.Child is WheelFace face) chosen = face.Highlight(e.GetPosition(face));
        else if (view.Child is GlassWheelFace glass) chosen = glass.Highlight(e.GetPosition(glass));
    }
    void ClickWheel(object sender, MouseButtonEventArgs e)
    {
        if (!clickMode) return;
        if (e.ChangedButton == MouseButton.Right) {Dismiss(); e.Handled = true; return;}
        if (e.ChangedButton != MouseButton.Left) return;
        ClickMove(sender,e);
        var paths = files;
        var pick = chosen >= 0 && chosen < sectors.Length ? sectors[chosen] : null;
        Dismiss();
        if (pick != null && paths.Length > 0) open(paths,pick);
        e.Handled = true;
    }
    void HandleWheelKeyDown(object sender, KeyEventArgs e)
    {
        if (!clickMode || e.Key != Key.Escape) return;
        Dismiss(); e.Handled = true;
    }
    void Tick(object? sender, EventArgs args)
    {
        if(clickMode)
        {
            if(Down(Escape)){Dismiss();return;}
            bool left=Down(LeftButton),right=Down(RightButton);
            if((left&&!leftWasDown)||(right&&!rightWasDown))
            {
                var hwnd=new WindowInteropHelper(this).Handle;
                var transform=HwndSource.FromHwnd(hwnd)?.CompositionTarget?.TransformFromDevice??Matrix.Identity;
                var cursor=Forms.Cursor.Position;
                var point=transform.Transform(new Point(cursor.X,cursor.Y));
                if(!new Rect(Left,Top,Width,Height).Contains(point)){Dismiss();return;}
            }
            leftWasDown=left;rightWasDown=right;
            return;
        }
        if (!Down(1)) {start = null; blocked = false; if (IsVisible) Dismiss(); return;}
        if (Down(Escape)) {Dismiss(); blocked = true; return;}
        if (blocked) return;
        var current = Forms.Cursor.Position;
        start ??= current;
        if (!IsVisible && Down(shortcut) && Math.Abs(start.Value.X-current.X)+Math.Abs(start.Value.Y-current.Y) > 6)
        {
            var hwnd = new WindowInteropHelper(this).EnsureHandle();
            var transform = HwndSource.FromHwnd(hwnd)!.CompositionTarget!.TransformFromDevice;
            var center = transform.Transform(new Point(current.X,current.Y));
            var area = Forms.Screen.FromPoint(current).WorkingArea;
            var topLeft = transform.Transform(new Point(area.Left,area.Top));
            var bottomRight = transform.Transform(new Point(area.Right,area.Bottom));
            SizeWindow(sectors.Length);
            Width=Math.Min(Width,bottomRight.X-topLeft.X);
            Height=Math.Min(Height,bottomRight.Y-topLeft.Y);
            Left = Math.Clamp(center.X-Width/2,topLeft.X,Math.Max(topLeft.X,bottomRight.X-Width));
            Top = Math.Clamp(center.Y-Height/2,topLeft.Y,Math.Max(topLeft.Y,bottomRight.Y-Height));
            Show(); timer.Interval = TimeSpan.FromMilliseconds(25);
        }
        if (!IsVisible) return;
        var tab = Down(Tab);
        if (tab && !tabWasDown && types.Length != 0) { more = !more; LayoutWheel(); }
        tabWasDown = tab;
    }
    void Dismiss()
    {
        clickMode=false;EnablePointer(false);ShowActivated=false;
        Hide();view.Child=null;sectors=[];files=[];types=[];url=null;
        more=false;chosen=-1;tabWasDown=false;leftWasDown=rightWasDown=false;
        timer.Interval=TimeSpan.FromMilliseconds(75);timer.IsEnabled=radialEnabled;
    }
    void Enter(object sender, DragEventArgs e)
    {
        try
        {
            clickMode = false; EnablePointer(false);
            files = e.Data.GetData(DataFormats.FileDrop) as string[] ?? [];
            url = null;
            if (files.Length > 0)
            {
                types = files.Select(Util.Ext).Distinct().ToArray();
                var allPdf = types.Length > 0 && types.All(ext => ext.Equals("pdf",StringComparison.OrdinalIgnoreCase));
                var allImages = types.Length > 0 && types.All(ext => formatGroups.GetValueOrDefault(ext) == "image");
                more = allPdf || (files.Length > 1 && allImages);
            }
            else
            {
                var text = e.Data.GetData(DataFormats.UnicodeText) as string;
                if (e.Data.GetData("UniformResourceLocatorW") is MemoryStream s) text = Encoding.Unicode.GetString(s.ToArray()).TrimEnd('\0');
                if (Uri.TryCreate(text, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https")
                {
                    url = uri.AbsoluteUri; types = [Util.Ext(uri.LocalPath)];
                }
            }
            LayoutWheel(); Over(sender,e);
        }
        catch (Exception) {e.Effects = DragDropEffects.None; e.Handled = true;}
    }
    void Over(object sender, DragEventArgs e)
    {
        bool allow = false;
        chosen = -1;
        if (view.Child is WheelFace face && (files.Length > 0 || url != null))
        {
            var pos = e.GetPosition(face);
            chosen = face.Highlight(pos);
            allow = chosen >= 0 || (pos-new Point(180,180)).Length <= face.HubRadius;
        }
        else if (view.Child is GlassWheelFace glass && (files.Length > 0 || url != null))
        {
            chosen=glass.Highlight(e.GetPosition(glass));
            allow=chosen>=0;
        }
        e.Effects = allow ? DragDropEffects.Copy : DragDropEffects.None;
        e.Handled = true;
    }
    void Accept(object sender, DragEventArgs e)
    {
        Over(sender,e);
        if (e.Effects == DragDropEffects.Copy)
        {
            var pick = chosen < 0 ? null : sectors[chosen];
            if (files.Length != 0) open(files,pick);
            else if (url != null) link(url,pick);
        }
        Dismiss(); blocked = true;
    }
    static string[] Prioritize(string[] items,string[] order)
    {
        var ranking = order.Select((value,index) => (value,index)).GroupBy(x => x.value,StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key,group => group.First().index,StringComparer.OrdinalIgnoreCase);
        return items.OrderBy(value => ranking.GetValueOrDefault(value,int.MaxValue)).ToArray();
    }
    WheelProfile? Profile()
    {
        if (profiles.Length == 0) return null;
        var kinds = types.Select(ext => formatGroups.GetValueOrDefault(ext,"other")).Distinct().ToArray();
        return profiles.FirstOrDefault(p => p.Enabled && kinds.Length > 0 && kinds.All(kind => p.Groups.Contains(kind,StringComparer.OrdinalIgnoreCase)))
            ?? profiles.FirstOrDefault(p => p.Enabled);
    }
    void LayoutWheel()
    {
        string[] Common(Dictionary<string,string[]> entries) => types.Length == 0 ? [] :
            entries.GetValueOrDefault(types[0],[]).Where(t => types.All(ext => entries.GetValueOrDefault(ext,[]).Contains(t))).ToArray();
        var profile = Profile();
        var compatible = Prioritize(Common(formats),profile?.FormatOrder ?? []);
        var pinned = pins.Where(p => compatible.Contains(p.Target) && (string.IsNullOrEmpty(p.InputGroup) || types.All(ext => formatGroups.GetValueOrDefault(ext) == p.InputGroup))).Take(3).ToArray();
        var allPdf = types.Length > 0 && types.All(ext => ext.Equals("pdf",StringComparison.OrdinalIgnoreCase));
        var allImages = types.Length > 0 && types.All(ext => formatGroups.GetValueOrDefault(ext) == "image");
        var smartOrder = allPdf ? new[] {"pdfImages","split","merge"} : allImages && files.Length > 1 ? new[] {"merge"} : Array.Empty<string>();
        var profileOrder = profile?.Actions.Select(action => action.ToLowerInvariant()) ?? Enumerable.Empty<string>();
        var quickActions = Prioritize(Common(actions).Where(action => action != "merge" || files.Length > 1).ToArray(),
            smartOrder.Concat(profileOrder).Distinct(StringComparer.OrdinalIgnoreCase).ToArray());
        sectors = more || compatible.Length == 0
            ? quickActions.Take(8).Select(s => new Choice(s == "merge" && allPdf ? "دمج ملفات PDF" : ToolNames.GetValueOrDefault(s,s),Tool:s)).ToArray()
            : compatible.Where(ext => types.Length != 1 || ext != types[0]).Take(8-pinned.Length).Select(s => new Choice(s.ToUpperInvariant(),s))
                .Concat(pinned.Select(p => new Choice(p.Title,p.Target,p.Tool,p.Id))).ToArray();
        if (sectors.Length == 1) sectors = [sectors[0],new Choice("المزيد")];
        chosen = -1;
        if (design == null || (url == null && files.Length == 0)) { view.Child=null; EnablePointer(false); return; }
        SizeWindow(sectors.Length);
        if (design.Style.Mode.Equals("glass",StringComparison.OrdinalIgnoreCase))
            view.Child=new GlassWheelFace(design,sectors,more?"إجراءات سريعة":"صيغ التحويل",files.Length>0?$"الملفات: {files.Length}":"رابط ويب");
        else view.Child = new WheelFace(design,sectors,sectors.Length == 0 ? "فتح الملف" : more ? "أدوات سريعة" : "تحويل إلى");
        EnablePointer(clickMode);
        view.UpdateLayout();
    }
    public void Dispose() {timer.Stop();Close();}
}