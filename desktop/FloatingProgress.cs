using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;

namespace AlgConvert;

internal sealed class FloatingProgress : Window
{
    readonly TextBlock caption = new() {FontSize=13,FontWeight=FontWeights.SemiBold,Foreground=Brushes.White,FlowDirection=FlowDirection.RightToLeft};
    readonly ProgressBar bar = new() {Minimum=0,Maximum=100,Height=5,Foreground=new SolidColorBrush(Color.FromRgb(90,132,255)),Background=new SolidColorBrush(Color.FromRgb(52,66,94))};
    public FloatingProgress()
    {
        Width=280; Height=72; WindowStyle=WindowStyle.None; ResizeMode=ResizeMode.NoResize; ShowInTaskbar=false;
        ShowActivated=false; Topmost=true; AllowsTransparency=true; Background=Brushes.Transparent;
        var content=new StackPanel {Margin=new Thickness(15,12,15,12),VerticalAlignment=VerticalAlignment.Center};
        content.Children.Add(caption); content.Children.Add(new Border {Height=9,Background=Brushes.Transparent}); content.Children.Add(bar);
        Content=new Border {CornerRadius=new CornerRadius(14),Background=new SolidColorBrush(Color.FromRgb(20,34,63)),Padding=new Thickness(2),Child=content};
    }
    public void UpdateProgress(int percent)
    {
        if(percent<0){if(IsVisible)Hide();return;}
        bar.Value=Math.Clamp(percent,0,100);
        caption.Text=$"ALG-CONVERT  ·  جارٍ التحويل {Math.Clamp(percent,0,100)}٪";
        if(!IsVisible){Show();var area=SystemParameters.WorkArea;Left=area.Right-Width-18;Top=area.Bottom-Height-18;}
    }
}
