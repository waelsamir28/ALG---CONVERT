using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Threading;
using Forms=System.Windows.Forms;

namespace AlgConvert;

// A short-lived, non-activating glass toast for work that starts from Explorer.
internal sealed class ProgressToastWindow : Window
{
    [DllImport("user32.dll")] static extern nint GetWindowLongPtrW(nint hwnd,int index);
    [DllImport("user32.dll")] static extern nint SetWindowLongPtrW(nint hwnd,int index,nint value);
    const int ExtendedStyle=-20,NoActivate=0x08000000,ToolWindow=0x00000080;
    readonly TextBlock icon=new() {FontSize=20,FontWeight=FontWeights.Bold,TextAlignment=TextAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
    readonly TextBlock fileName=new() {FontSize=13,FontWeight=FontWeights.Bold,TextTrimming=TextTrimming.CharacterEllipsis,VerticalAlignment=VerticalAlignment.Center};
    readonly TextBlock target=new() {FontSize=10,FontWeight=FontWeights.Bold,TextAlignment=TextAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
    readonly TextBlock status=new() {FontSize=11,TextTrimming=TextTrimming.CharacterEllipsis,VerticalAlignment=VerticalAlignment.Center};
    readonly TextBlock percent=new() {FontSize=11,FontWeight=FontWeights.Bold,TextAlignment=TextAlignment.Left,VerticalAlignment=VerticalAlignment.Center};
    readonly ProgressBar bar=new() {Minimum=0,Maximum=100,Height=5,BorderThickness=new Thickness(0),VerticalAlignment=VerticalAlignment.Center};
    readonly Border iconSurface=new() {Width=40,Height=40,CornerRadius=new CornerRadius(14),Child=null};
    readonly Border targetSurface=new() {Padding=new Thickness(8,3,8,3),CornerRadius=new CornerRadius(8),BorderThickness=new Thickness(1)};
    readonly Border surface;
    readonly DispatcherTimer dismissTimer=new() {Interval=TimeSpan.FromMilliseconds(2500)};
    readonly Action<string>? dismissed;
    string? currentId,suppressedId;
    Color accent=Color.FromRgb(43,101,238);
    bool dark;

    public ProgressToastWindow(Action<string>? dismissed=null)
    {
        this.dismissed=dismissed;
        Width=445;Height=88;WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;
        ShowInTaskbar=false;ShowActivated=false;Topmost=true;AllowsTransparency=true;
        Background=Brushes.Transparent;FlowDirection=FlowDirection.RightToLeft;
        AutomationProperties.SetName(this,"إشعار تقدم التحويل");
        surface=new Border {CornerRadius=new CornerRadius(19),BorderThickness=new Thickness(1),Padding=new Thickness(13,10,12,10),Effect=new DropShadowEffect {Color=Color.FromRgb(5,15,36),BlurRadius=27,ShadowDepth=8,Opacity=.25}};
        surface.Child=ComposeContent();Content=surface;
        SourceInitialized+=(_,_)=>{
            var hwnd=new WindowInteropHelper(this).Handle;
            var style=GetWindowLongPtrW(hwnd,ExtendedStyle);
            SetWindowLongPtrW(hwnd,ExtendedStyle,style|(nint)NoActivate|(nint)ToolWindow);
        };
        dismissTimer.Tick+=(_,_)=>HideToast();
        Closed+=(_,_)=>dismissTimer.Stop();
    }

    UIElement ComposeContent()
    {
        var layout=new Grid {FlowDirection=FlowDirection.RightToLeft};
        layout.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(42)});
        layout.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(11)});
        layout.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(1,GridUnitType.Star)});
        iconSurface.Child=icon;
        Grid.SetColumn(iconSurface,0);layout.Children.Add(iconSurface);

        var body=new Grid {VerticalAlignment=VerticalAlignment.Center};
        body.RowDefinitions.Add(new RowDefinition {Height=GridLength.Auto});
        body.RowDefinitions.Add(new RowDefinition {Height=GridLength.Auto});
        body.RowDefinitions.Add(new RowDefinition {Height=new GridLength(6)});
        Grid.SetColumn(body,2);layout.Children.Add(body);

        var heading=new Grid {FlowDirection=FlowDirection.RightToLeft};
        heading.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(1,GridUnitType.Star)});
        heading.ColumnDefinitions.Add(new ColumnDefinition {Width=GridLength.Auto});
        heading.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(8)});
        heading.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(27)});
        Grid.SetRow(heading,0);body.Children.Add(heading);
        Grid.SetColumn(fileName,0);heading.Children.Add(fileName);
        targetSurface.Child=target;Grid.SetColumn(targetSurface,1);heading.Children.Add(targetSurface);
        var close=new Button {Content="×",Width=26,Height=26,Padding=new Thickness(0),FontSize=18,FontWeight=FontWeights.Normal,BorderThickness=new Thickness(0),Background=Brushes.Transparent,Foreground=Brushes.Gray,ToolTip="إخفاء الإشعار",VerticalContentAlignment=VerticalAlignment.Center,HorizontalContentAlignment=HorizontalAlignment.Center};
        AutomationProperties.SetName(close,"إخفاء إشعار التقدم");
        close.Click+=(_,_)=>{
            var id=currentId;
            if(!string.IsNullOrEmpty(id))suppressedId=id;
            HideToast();
            if(!string.IsNullOrEmpty(id))dismissed?.Invoke(id);
        };Grid.SetColumn(close,3);heading.Children.Add(close);

        var details=new Grid {Margin=new Thickness(0,4,0,4)};
        details.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(1,GridUnitType.Star)});
        details.ColumnDefinitions.Add(new ColumnDefinition {Width=new GridLength(44)});
        Grid.SetRow(details,1);body.Children.Add(details);
        Grid.SetColumn(status,0);details.Children.Add(status);
        Grid.SetColumn(percent,1);details.Children.Add(percent);
        Grid.SetRow(bar,2);body.Children.Add(bar);
        return layout;
    }

    public void Update(JsonElement data)
    {
        var id=data.Text("id");
        var state=data.Text("state");
        if(state=="dismiss")
        {
            if(string.IsNullOrEmpty(currentId)||id==currentId)
            {
                if(id.Length>0)suppressedId=id;
                HideToast();
            }
            return;
        }
        if(state is not ("working" or "success" or "error"))return;
        if(suppressedId==id)return;
        if(state=="working")
        {
            if(suppressedId!=null)suppressedId=null;
            currentId=id;
        }
        else
        {
            if(currentId!=null&&currentId!=id)return;
            if(suppressedId!=null)suppressedId=null;
            currentId??=id;
        }

        int value=ReadPercent(data);
        if(state=="success")value=100;
        if(data.TryGetProperty("accent",out var accentValue)&&accentValue.ValueKind==JsonValueKind.String)
            accent=ReadAccent(accentValue.GetString());
        dark=data.Flag("dark");
        var foreground=new SolidColorBrush(dark?Color.FromRgb(239,245,255):Color.FromRgb(22,33,56));
        var muted=new SolidColorBrush(dark?Color.FromRgb(175,191,216):Color.FromRgb(93,108,132));
        var tint=Color.FromArgb((byte)(dark?48:28),accent.R,accent.G,accent.B);
        surface.Background=new LinearGradientBrush(
            WithAlpha(dark?Color.FromRgb(23,35,55):Colors.White,(byte)(dark?246:248)),
            WithAlpha(dark?Color.FromRgb(16,25,42):Color.FromRgb(242,247,255),(byte)(dark?240:243)),
            new Point(0,0),new Point(1,1));
        surface.BorderBrush=new SolidColorBrush(Color.FromArgb(100,accent.R,accent.G,accent.B));
        surface.Effect=new DropShadowEffect {Color=accent,BlurRadius=28,ShadowDepth=8,Opacity=.23};
        iconSurface.Background=new SolidColorBrush(tint);
        iconSurface.BorderBrush=new SolidColorBrush(Color.FromArgb(115,accent.R,accent.G,accent.B));
        iconSurface.BorderThickness=new Thickness(1);
        targetSurface.Background=new SolidColorBrush(Color.FromArgb((byte)(dark?37:21),accent.R,accent.G,accent.B));
        targetSurface.BorderBrush=new SolidColorBrush(Color.FromArgb(94,accent.R,accent.G,accent.B));
        target.Foreground=new SolidColorBrush(accent);target.FlowDirection=FlowDirection.LeftToRight;
        fileName.Foreground=foreground;status.Foreground=muted;percent.Foreground=new SolidColorBrush(accent);
        bar.Foreground=new SolidColorBrush(accent);bar.Background=new SolidColorBrush(Color.FromArgb((byte)(dark?54:36),accent.R,accent.G,accent.B));
        fileName.Text=string.IsNullOrWhiteSpace(data.Text("fileName"))?"الملف":data.Text("fileName");
        target.Text=data.Text("target").ToUpperInvariant();
        bar.Value=Math.Clamp(value,0,100);

        if(state=="working")
        {
            icon.Text="↻";icon.Foreground=new SolidColorBrush(accent);
            status.Text="جارٍ معالجة الملف";percent.Text=$"{value}%";
            dismissTimer.Stop();
        }
        else if(state=="success")
        {
            icon.Text="✓";icon.Foreground=new SolidColorBrush(Color.FromRgb(27,171,124));
            status.Text="اكتمل التحويل بنجاح";percent.Text="100%";
            dismissTimer.Stop();dismissTimer.Start();
        }
        else
        {
            icon.Text="!";icon.Foreground=new SolidColorBrush(Color.FromRgb(220,62,83));
            var message=data.Text("message");
            status.Text=string.IsNullOrWhiteSpace(message)?"فشل التحويل":message;
            status.ToolTip=status.Text;percent.Text=$"{Math.Clamp(value,0,100)}%";
            bar.Foreground=new SolidColorBrush(Color.FromRgb(220,62,83));
            dismissTimer.Stop();dismissTimer.Start();
        }
        if(!IsVisible)ShowOnActiveScreen();
        else PlaceOnActiveScreen();
    }

    void ShowOnActiveScreen()
    {
        PlaceOnActiveScreen();
        Show();
    }

    void PlaceOnActiveScreen()
    {
        var hwnd=new WindowInteropHelper(this).EnsureHandle();
        var transform=HwndSource.FromHwnd(hwnd)?.CompositionTarget?.TransformFromDevice??Matrix.Identity;
        var area=Forms.Screen.FromPoint(Forms.Cursor.Position).WorkingArea;
        var topLeft=transform.Transform(new Point(area.Left,area.Top));
        var bottomRight=transform.Transform(new Point(area.Right,area.Bottom));
        Left=Math.Max(topLeft.X,bottomRight.X-Width-18);
        Top=Math.Max(topLeft.Y,bottomRight.Y-Height-18);
    }

    public void Dismiss()=>HideToast();

    void HideToast()
    {
        dismissTimer.Stop();
        if(IsVisible)Hide();
        currentId=null;
    }

    static int ReadPercent(JsonElement data)=>data.TryGetProperty("percent",out var value)&&value.TryGetInt32(out var percent)?Math.Clamp(percent,0,100):0;
    static Color WithAlpha(Color color,byte alpha)=>Color.FromArgb(alpha,color.R,color.G,color.B);
    static Color ReadAccent(string? value)
    {
        try {if(ColorConverter.ConvertFromString(value??"") is Color color)return color;}
        catch(FormatException){}
        catch(InvalidOperationException){}
        return Color.FromRgb(43,101,238);
    }
}
