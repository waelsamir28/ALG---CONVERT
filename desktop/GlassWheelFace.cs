using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;
using Shape = System.Windows.Shapes.Path;

namespace AlgConvert;

// A frosted, rectangular counterpart to the segmented radial wheel. Geometry is
// kept in the same local coordinate system so the non-activating OLE overlay can
// use exact button hit boxes while files are dragged from Explorer.
internal sealed class GlassWheelFace : Canvas
{
    readonly WheelPalette palette;
    readonly WheelStyle style;
    readonly Choice[] choices;
    readonly (Rect Bounds, Border Surface)[] buttons;
    int active = -1;

    static Color ColorOf(string hex) => (Color)ColorConverter.ConvertFromString(hex);
    static SolidColorBrush Paint(string hex, double opacity = 1)
    {
        var brush = new SolidColorBrush(ColorOf(hex)) {Opacity = opacity};
        brush.Freeze();
        return brush;
    }
    static void Place(UIElement element, double x, double y)
    {
        SetLeft(element,x); SetTop(element,y);
    }

    public GlassWheelFace(WheelDesign design, Choice[] choices, string heading, string source)
    {
        this.choices = choices;
        style = design.Style;
        palette = design.Palette;
        var width = Math.Clamp(style.Size,280,440);
        var columns = Math.Clamp(style.Columns,1,4);
        var rows = Math.Max(1,(choices.Length+columns-1)/columns);
        var gap = Math.Clamp(style.Gap,0,14);
        var buttonHeight = Math.Clamp(style.ButtonHeight,48,88);
        const double padding = 14, headerHeight = 23, footerHeight = 15, sectionGap = 10;
        var height = padding*2 + headerHeight + sectionGap + rows*buttonHeight + (rows-1)*gap + sectionGap + footerHeight;
        Width = width; Height = height;
        IsHitTestVisible = false;

        var surfaceColor = ColorOf(palette.Surface);
        surfaceColor.A = 242;
        var panel = new Border {
            Width=width, Height=height,
            Background=new SolidColorBrush(surfaceColor),
            BorderBrush=Paint(palette.Glow,.55), BorderThickness=new Thickness(1),
            CornerRadius=new CornerRadius(22),
            Effect=new System.Windows.Media.Effects.DropShadowEffect {Color=Color.FromRgb(12,27,58),BlurRadius=26,ShadowDepth=8,Opacity=.28}
        };
        Place(panel,0,0); Children.Add(panel);

        var headingBlock = new TextBlock {
            Text=heading, Width=width-padding*2, Height=headerHeight,
            FontFamily=new FontFamily("Cairo, Segoe UI"), FontSize=14, FontWeight=FontWeights.Bold,
            Foreground=Paint(palette.Ink), TextTrimming=TextTrimming.CharacterEllipsis,
            TextAlignment=TextAlignment.Right, VerticalAlignment=VerticalAlignment.Center
        };
        Place(headingBlock,padding,9); Children.Add(headingBlock);
        var sourceBlock = new TextBlock {
            Text=source, Width=Math.Min(110,width*.38), Height=headerHeight,
            FontFamily=new FontFamily("Cairo, Segoe UI"), FontSize=9.5, FontWeight=FontWeights.SemiBold,
            Foreground=Paint(palette.Muted), TextTrimming=TextTrimming.CharacterEllipsis,
            TextAlignment=TextAlignment.Left, VerticalAlignment=VerticalAlignment.Center
        };
        Place(sourceBlock,padding,9); Children.Add(sourceBlock);

        var contentWidth = width-padding*2;
        var buttonWidth = (contentWidth-gap*(columns-1))/columns;
        buttons = new (Rect,Border)[choices.Length];
        for (var i=0;i<choices.Length;i++)
        {
            var row=i/columns; var column=i%columns;
            var x=padding+column*(buttonWidth+gap);
            var y=padding+headerHeight+sectionGap+row*(buttonHeight+gap);
            var color=palette.Colors[i%palette.Colors.Length];
            var radius=style.ButtonShape switch {
                "pill" => buttonHeight/2,
                "square" => 6,
                _ => 15
            };
            var button = new Border {
                Width=buttonWidth, Height=buttonHeight,
                Background=Paint(color,.16), BorderBrush=Paint(color,.48), BorderThickness=new Thickness(1),
                CornerRadius=new CornerRadius(radius), RenderTransformOrigin=new Point(.5,.5),
                Child=new Grid {ColumnDefinitions={new ColumnDefinition {Width=new GridLength(27)},new ColumnDefinition {Width=new GridLength(1,GridUnitType.Star)}}}
            };
            var body=(Grid)button.Child;
            var icon=new Shape {
                Data=design.Icon(choices[i]), Width=20, Height=20, Stretch=Stretch.Uniform,
                Stroke=Paint(color), StrokeThickness=1.9, StrokeStartLineCap=PenLineCap.Round,
                StrokeEndLineCap=PenLineCap.Round, StrokeLineJoin=PenLineJoin.Round,
                HorizontalAlignment=HorizontalAlignment.Center, VerticalAlignment=VerticalAlignment.Center
            };
            body.Children.Add(icon);
            var label=new TextBlock {
                Text=choices[i].Label, FontFamily=new FontFamily("Cairo, Segoe UI"), FontSize=12,
                FontWeight=FontWeights.SemiBold, Foreground=Paint(palette.Ink),
                TextTrimming=TextTrimming.CharacterEllipsis, VerticalAlignment=VerticalAlignment.Center,
                Margin=new Thickness(8,0,7,0)
            };
            Grid.SetColumn(label,1); body.Children.Add(label);
            Place(button,x,y); Children.Add(button);
            buttons[i]=(new Rect(x,y,buttonWidth,buttonHeight),button);
        }

        var footTop=height-padding-footerHeight;
        var footDot=new Ellipse {Width=7,Height=7,Fill=Paint(palette.Accent),VerticalAlignment=VerticalAlignment.Center};
        Place(footDot,padding,footTop+4); Children.Add(footDot);
        var foot=new TextBlock {
            Text=$"{choices.Length} خيارات متوافقة  ·  Tab للتبديل",
            Width=width-padding*2-12, Height=footerHeight,
            FontFamily=new FontFamily("Cairo, Segoe UI"), FontSize=9.5, FontWeight=FontWeights.SemiBold,
            Foreground=Paint(palette.Muted), TextAlignment=TextAlignment.Right,
            VerticalAlignment=VerticalAlignment.Center
        };
        Place(foot,padding+11,footTop); Children.Add(foot);
    }

    public int Highlight(Point point)
    {
        var next=-1;
        for (var i=0;i<buttons.Length;i++)
            if (buttons[i].Bounds.Contains(point)) {next=i;break;}
        if (next==active)return active;
        for (var i=0;i<buttons.Length;i++)
        {
            var over=i==next; var button=buttons[i].Surface; var color=palette.Colors[i%palette.Colors.Length];
            button.Background=Paint(color,over?.38:.16);
            button.BorderBrush=Paint(over?palette.Accent:color,over?.9:.48);
            button.BorderThickness=new Thickness(over?1.8:1);
            button.RenderTransform=style.Hover&&over?new ScaleTransform(1.045,1.045):Transform.Identity;
        }
        active=next;
        return active;
    }
}
