using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using Forms = System.Windows.Forms;

namespace AlgConvert;

// Conversion feedback must not consume clicks or prevent the next Explorer drop.
internal sealed class WheelMeter : Window
{
    [DllImport("user32.dll")] static extern nint GetWindowLongPtrW(nint hwnd, int index);
    [DllImport("user32.dll")] static extern nint SetWindowLongPtrW(nint hwnd, int index, nint value);
    readonly Dictionary<string,int> progress = new();
    readonly Viewbox view = new() {IsHitTestVisible=false};
    WheelDesign? design;

    public WheelMeter()
    {
        Width = Height = 118; WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize;
        ShowActivated = ShowInTaskbar = false; Topmost = AllowsTransparency = true;
        Background = Brushes.Transparent; Content = view;
        SourceInitialized += (_,_) => {
            const int extendedStyle = -20, transparent = 0x20, noActivate = 0x08000000;
            nint hwnd = new WindowInteropHelper(this).Handle;
            SetWindowLongPtrW(hwnd, extendedStyle, GetWindowLongPtrW(hwnd,extendedStyle) | transparent | noActivate);
        };
    }
    public void Configure(WheelDesign current)
    {
        design = current;
        if (IsVisible) {view.Child = new WheelFace(design); Refresh();}
    }
    public void Begin(string id)
    {
        if (design == null) return;
        progress[id] = 0;
        if (!IsVisible)
        {
            var hwnd = new WindowInteropHelper(this).EnsureHandle();
            var transform = HwndSource.FromHwnd(hwnd)!.CompositionTarget!.TransformFromDevice;
            var area = Forms.Screen.FromPoint(Forms.Cursor.Position).WorkingArea;
            var corner = transform.Transform(new Point(area.Left, area.Bottom));
            Left = corner.X + 24; Top = corner.Y - Height - 24;
            view.Child = new WheelFace(design);
            Show();
        }
        Refresh();
    }
    public void Report(string id, int percent)
    {
        if (!progress.ContainsKey(id)) return;
        progress[id] = percent;
        Refresh();
    }
    public void Finish(string id)
    {
        progress.Remove(id);
        if (progress.Count == 0) { Hide(); view.Child=null; }
        else Refresh();
    }
    void Refresh()
    {
        if (view.Child is WheelFace face && progress.Count != 0) face.SetProgress(progress.Values.Average());
    }
}