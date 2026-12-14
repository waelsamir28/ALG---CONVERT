using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using Shape = System.Windows.Shapes.Path;

namespace AlgConvert;

internal record WheelPart(string D, double X, double Y, double Dx, double Dy, int Color);
internal record WheelLayout(double Hub, WheelPart[] Parts, double Scale);
internal record WheelPalette(string Accent, string Surface, string Ink, string Muted, string Label, string HoverInk, string Highlight, string Glow, string[] Colors);
internal record WheelStyle(double Size, string Entrance, string Easing, double Duration, string Effect, double Speed, bool Hover,
    string Mode="circle", string ButtonShape="rounded", int Columns=2, double ButtonHeight=62, double Gap=7);

internal sealed class WheelDesign(JsonElement payload)
{
    // The editor supplies contours for two to eight sectors in a 360-unit view box.
    public readonly WheelLayout[] Layouts = payload.GetProperty("layouts").Deserialize<WheelLayout[]>(Util.Json)!;
    public readonly WheelPalette Palette = payload.GetProperty("palette").Deserialize<WheelPalette>(Util.Json)!;
    public readonly WheelStyle Style = payload.GetProperty("settings").GetProperty("wheel").Deserialize<WheelStyle>(Util.Json)!;
    public readonly Geometry Emblem = Geometry.Parse(payload.Text("emblem"));
    readonly Dictionary<string, string> icons = payload.GetProperty("icons").Deserialize<Dictionary<string,string>>()!;
    readonly Dictionary<string, Geometry> glyphs = payload.GetProperty("wheelIcons").EnumerateObject()
        .ToDictionary(item => item.Name, item => Geometry.Parse(item.Value.GetString()!));

    public Geometry Icon(Choice choice)
    {
        string key = choice.Preset != null ? "pin" : choice.Target != null ? icons.GetValueOrDefault(choice.Target,"other") : choice.Tool;
        return glyphs.GetValueOrDefault(key, glyphs["other"]);
    }
}

internal sealed class WheelFace : Canvas
{
    const double Center = 180;
    readonly WheelPalette palette;
    readonly WheelStyle style;
    readonly WheelLayout layout;
    readonly List<(Shape Tile, Brush Background, Shape? Icon, TextBlock? Label, TranslateTransform Offset)> segments = new();
    readonly Canvas ring = Layer();
    readonly TextBlock title;
    readonly string idle;
    readonly Shape? progressArc;
    readonly Choice[]? choices;
    int active = -1;
    public double HubRadius => layout.Hub;
    static Canvas Layer() => new() { Width=360, Height=360, IsHitTestVisible=false };
    static Color ColorOf(string hex) => (Color)ColorConverter.ConvertFromString(hex);
    static SolidColorBrush Paint(string hex) => new(ColorOf(hex));
    static LinearGradientBrush Gradient(string from, string to) => new(ColorOf(from), ColorOf(to), new Point(.22,0), new Point(.78,1));

    static TextBlock Caption(Canvas parent, string text, Brush ink, double x, double y, double size, double width)
    {
        var label = new TextBlock {
            Text=text, Foreground=ink, FontFamily=new FontFamily("Cairo, Segoe UI"), FontWeight=FontWeights.Bold, FontSize=size,
            TextAlignment=TextAlignment.Center, Width=width, TextTrimming=TextTrimming.CharacterEllipsis, IsHitTestVisible=false
        };
        SetLeft(label,x-width/2); SetTop(label,y-size*.7);
        parent.Children.Add(label);
        return label;
    }

    static Ellipse Disc(Canvas parent, double x, double y, double radius, Brush fill, Brush? outline = null, double thickness = 0)
    {
        var disc = new Ellipse {Width=radius*2,Height=radius*2,Fill=fill,Stroke=outline,StrokeThickness=thickness};
        SetLeft(disc,x-radius); SetTop(disc,y-radius); parent.Children.Add(disc);
        return disc;
    }

    public WheelFace(WheelDesign design, Choice[]? choices = null, string idle = "")
    {
        Width = Height = 360; IsHitTestVisible = false;
        this.choices = choices; this.idle = idle;
        palette = design.Palette; style = design.Style;
        layout = design.Layouts[Math.Clamp(choices?.Length ?? 8,2,8)-2];
        Children.Add(ring);
        for (int i=0; i<(choices?.Length ?? 8); i++)
        {
            var part = layout.Parts[i];
            var fill = Gradient(palette.Colors[part.Color],palette.Colors[(part.Color+1)%8]);
            var edge = Paint(palette.Label); edge.Opacity = .28;
            var tile = new Shape {Data=Geometry.Parse(part.D), Fill=fill, Stroke=edge, StrokeThickness=.8};
            var group = Layer(); var offset = new TranslateTransform();
            var content = Layer(); content.RenderTransform = offset;
            group.Children.Add(content); ring.Children.Add(group); content.Children.Add(tile);
            Shape? icon = null;
            TextBlock? label = null;
            if (choices != null)
            {
                double scale = layout.Scale;
                icon = new Shape {Data=design.Icon(choices[i]), Stroke=Paint(palette.Label),StrokeThickness=1.85,
                    StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round,StrokeLineJoin=PenLineJoin.Round,
                    RenderTransform=new ScaleTransform(.9*scale,.9*scale)};
                SetLeft(icon,part.X-10.8*scale); SetTop(icon,part.Y-21.2*scale); content.Children.Add(icon);
                var text = choices[i].Label;
                label = Caption(content,text,Paint(palette.Label),part.X,part.Y+12*scale,(text.Length > 5 ? 12 : 14)*scale,64*scale);
                if (style.Entrance == "cascade") Enter(group,style.Duration*.52,style.Duration*.48*i/choices.Length);
            }
            segments.Add((tile,fill,icon,label,offset));
        }
        double hub = layout.Hub;
        Disc(this,Center,Center,hub,Paint(palette.Surface));
        if (choices == null)
        {
            var faint = Paint(palette.Accent); faint.Opacity = .16;
            Disc(this,Center,Center,hub-6,Brushes.Transparent,faint,6);
            progressArc = new Shape {Stroke=Paint(palette.Accent),StrokeThickness=6,StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round};
            Children.Add(progressArc);
            title = Caption(this,"0%",Paint(palette.Ink),Center,Center,39,hub*1.8);
            if (SystemParameters.ClientAreaAnimation) AnimateWork();
            return;
        }
        double factor = Math.Min(1.13,hub/74);
        var mark = new Canvas {Width=48, Height=48, RenderTransform=new ScaleTransform(.75*factor,.75*factor)};
        mark.Children.Add(new Shape {Data=design.Emblem, Fill=Gradient(palette.Colors[6],palette.Accent)});
        mark.Children.Add(new Shape {Data=design.Emblem, Fill=Paint(palette.Accent), RenderTransform=new RotateTransform(180,24,24)});
        SetLeft(mark,Center-18*factor); SetTop(mark,Center-47*factor); Children.Add(mark);
        title = Caption(this,idle,Paint(palette.Ink),Center,Center+7*factor,17*factor,hub*1.82);
        Caption(this,"Tab  /  ALG-CONVERT",Paint(palette.Muted),Center,Center+34*factor,10.5*factor,hub*1.9);
        if (style.Entrance != "cascade") Enter(this,style.Duration,0);
    }

    public int Highlight(Point position)
    {
        // Hit-test the displayed paths rather than approximating curved edges by angle.
        int index = -1;
        for (int i=0; i<segments.Count; i++)
        {
            // The lifted artwork moves, but the drop contour stays at its rest position.
            var local = TranslatePoint(position,ring.Children[i]);
            if (segments[i].Tile.Data.FillContains(local)) { index = i; break; }
        }
        if (index == active) return active;
        void Set(int i, bool over)
        {
            var part = layout.Parts[i]; var segment = segments[i];
            var ink = Paint(over ? palette.HoverInk : palette.Label);
            segment.Tile.Fill = over ? Paint(palette.Highlight) : segment.Background;
            segment.Label!.Foreground = ink; segment.Icon!.Stroke = ink;
            if (!style.Hover || !SystemParameters.ClientAreaAnimation) return;
            var duration = TimeSpan.FromMilliseconds(160);
            segment.Offset.BeginAnimation(TranslateTransform.XProperty,new DoubleAnimation(over ? part.Dx : 0,duration));
            segment.Offset.BeginAnimation(TranslateTransform.YProperty,new DoubleAnimation(over ? part.Dy : 0,duration));
        }
        if (active >= 0) Set(active,false);
        if (index >= 0) Set(index,true);
        active = index;
        title.Text = active < 0 ? idle : choices![active].Label;
        title.FontSize = (title.Text.Length > 13 ? 13 : 17)*Math.Min(1.13,layout.Hub/74);
        return index;
    }

    void Enter(Canvas group, double duration, double delay)
    {
        if (!SystemParameters.ClientAreaAnimation || style.Entrance == "none") return;
        IEasingFunction? easing = style.Easing switch {
            "linear" => null, "spring" => new BackEase {Amplitude=.75,EasingMode=EasingMode.EaseOut},
            _ => new CubicEase {EasingMode=EasingMode.EaseOut}
        };
        DoubleAnimation Animate(double from,double to) => new(from,to,TimeSpan.FromMilliseconds(duration)) {
            BeginTime=TimeSpan.FromMilliseconds(delay), EasingFunction=easing
        };
        group.Opacity = 0;
        var fade = Animate(0,1);
        if (style.Easing == "spring") fade.EasingFunction = new QuadraticEase {EasingMode=EasingMode.EaseOut};
        group.BeginAnimation(OpacityProperty,fade);
        if (style.Entrance == "fade") return;
        bool spin = style.Entrance == "spin";
        var scale = new ScaleTransform(1,1,Center,Center);
        var transform = new TransformGroup(); transform.Children.Add(scale);
        scale.BeginAnimation(ScaleTransform.ScaleXProperty,Animate(spin ? .63 : .45,1));
        scale.BeginAnimation(ScaleTransform.ScaleYProperty,Animate(spin ? .63 : .45,1));
        if (spin)
        {
            var turn = new RotateTransform(0,Center,Center); transform.Children.Add(turn);
            turn.BeginAnimation(RotateTransform.AngleProperty,Animate(-44,0));
        }
        group.RenderTransform = transform;
    }

    public void SetProgress(double value)
    {
        if (progressArc == null) return;
        double percent = Math.Clamp(Math.Round(value),0,100), radius = layout.Hub-6;
        title.Text = $"{percent}%";
        var angle = Math.Min(99.99,percent)*Math.PI/50;
        var arc = new StreamGeometry();
        using (var ctx = arc.Open())
        {
            ctx.BeginFigure(new Point(Center,Center-radius),false,false);
            ctx.ArcTo(new Point(Center+Math.Sin(angle)*radius,Center-Math.Cos(angle)*radius),new Size(radius,radius),0,
                angle > Math.PI,SweepDirection.Clockwise,true,false);
        }
        progressArc.Data = arc;
    }

    void AnimateWork()
    {
        var seconds = 1.6 / Math.Max(.5,style.Speed);
        if (style.Effect == "orbit")
        {
            var orbit = Layer();
            var rotate = new RotateTransform(0,Center,Center); orbit.RenderTransform = rotate;
            Disc(orbit,Center,Center-layout.Hub+6,9,Paint(palette.Accent),Paint(palette.Surface),2);
            Children.Add(orbit);
            rotate.BeginAnimation(RotateTransform.AngleProperty,new DoubleAnimation(0,360,TimeSpan.FromSeconds(seconds)) {RepeatBehavior=RepeatBehavior.Forever});
            return;
        }
        void Pulse(UIElement element,double delay,bool wave)
        {
            DoubleAnimation Cycle(double start,double end) => new(start,end,TimeSpan.FromSeconds(seconds/2)) {
                BeginTime=TimeSpan.FromSeconds(delay), AutoReverse=true, RepeatBehavior=RepeatBehavior.Forever,
                EasingFunction=new SineEase {EasingMode=EasingMode.EaseInOut}
            };
            var scale = new ScaleTransform(1,1,Center,Center); element.RenderTransform = scale;
            scale.BeginAnimation(ScaleTransform.ScaleXProperty,Cycle(wave ? 1 : .975,1.04));
            scale.BeginAnimation(ScaleTransform.ScaleYProperty,Cycle(wave ? 1 : .975,1.04));
            element.BeginAnimation(OpacityProperty,wave ? Cycle(1,.54) : Cycle(.7,1));
        }
        if (style.Effect == "pulse") Pulse(ring,0,false);
        if (style.Effect == "wave") for (int i=0;i<ring.Children.Count;i++) Pulse(ring.Children[i],seconds*i/ring.Children.Count,true);
    }
}