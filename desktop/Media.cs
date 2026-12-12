using System.Diagnostics;
using System.Globalization;

namespace AlgConvert;

internal static class Media
{
    static readonly HashSet<string> Flags = ["-v","-ss","-t","-i","-map","-c:s","-map_metadata","-map_chapters","-1","-frames:v","-vn","-b:a","-b:v","-maxrate","-bufsize","-c:a","-vf","-an","-pix_fmt","-c:v","-crf","-preset","-x265-params","-cpu-used","-r","-ar","-q:a","-cq","-rc","-global_quality","-look_ahead","-quality","-qp_p_i","-qp_p_b"];
    static readonly HashSet<string> AudioTargets = ["mp3","aac","m4a","opus","ogg","wma","aiff","ac3","flac","wav"];

    public static bool Hardware(string value) => value.EndsWith("_nvenc",StringComparison.Ordinal) || value.EndsWith("_qsv",StringComparison.Ordinal) || value.EndsWith("_amf",StringComparison.Ordinal);
    public static void Validate(string[] args, string target)
    {
        if (args.Length < 5 || args[^1] != "output." + target || args.Count(a => a == "-i") != 1 ||
            args.Any(a => a.Length > 120 || a.Contains('/') || a.Contains('@') || a.StartsWith('-') && !Flags.Contains(a)))
            throw new ArgumentException("خيارات التحويل غير صالحة.");
    }
    public static async Task<double> Duration(string ffprobe, string working, string input,CancellationToken cancellationToken=default)
    {
        var info = new ProcessStartInfo(ffprobe) {WorkingDirectory=working,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
        foreach (string arg in new[]{"-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",input}) info.ArgumentList.Add(arg);
        using var process = Process.Start(info) ?? throw new IOException("تعذّر تشغيل FFprobe.");
        Task<string> stdout=process.StandardOutput.ReadToEndAsync(), stderr=process.StandardError.ReadToEndAsync();
        try {await process.WaitForExitAsync(cancellationToken);}
        catch(OperationCanceledException)
        {
            try {process.Kill(true);}catch(InvalidOperationException){}
            await process.WaitForExitAsync();
            throw;
        }
        string text=await stdout; await stderr;
        if (process.ExitCode != 0 || !double.TryParse(text.Trim(),NumberStyles.Float,CultureInfo.InvariantCulture,out double seconds) || !double.IsFinite(seconds) || seconds <= 0)
            throw new InvalidDataException("تعذّر تحديد مدة الوسائط لضبط الحجم المستهدف.");
        return seconds;
    }
    static string? Option(string[] args, string key)
    {
        int i=Array.IndexOf(args,key);
        return i>=0 && i+1<args.Length ? args[i+1] : null;
    }
    static void SetOption(List<string> args,string key,string value)
    {
        int i=args.IndexOf(key);
        if (i>=0) args[i+1]=value;
        else {args.Insert(args.Count-1,value); args.Insert(args.Count-1,key);}
    }
    static void RemoveOption(List<string> args,string key)
    {
        int i=args.IndexOf(key);
        if(i>=0){args.RemoveAt(i);if(i<args.Count)args.RemoveAt(i);}
    }
    public static string[] LimitBitrate(string[] source,string target,double megabytes,double duration)
    {
        double start=double.TryParse(Option(source,"-ss"),NumberStyles.Float,CultureInfo.InvariantCulture,out double seek)?seek:0;
        double requested=double.TryParse(Option(source,"-t"),NumberStyles.Float,CultureInfo.InvariantCulture,out double cut)?cut:double.PositiveInfinity;
        double seconds=Math.Max(.1,Math.Min(requested,duration-start));
        double bps=Math.Clamp(megabytes*1024*1024*8*.88/seconds,16000,50_000_000);
        var args=source.ToList();
        if (AudioTargets.Contains(target))
        {
            RemoveOption(args,"-q:a");
            SetOption(args,"-b:a",$"{Math.Max(16,Math.Round(bps/1000))}k");
        }
        else if (target is "mp4" or "mkv" or "mov" or "webm" or "mpeg" or "avi" or "wmv" or "flv" or "ogv")
        {
            RemoveOption(args,"-crf");
            long audioReserve=source.Contains("-an")?0:128_000;
            string rate=$"{Math.Max(64,Math.Round(Math.Max(64_000,bps-audioReserve)/1000))}k";
            SetOption(args,"-b:v",rate); SetOption(args,"-maxrate",rate); SetOption(args,"-bufsize",$"{Math.Max(128,Math.Round(Math.Max(128_000,bps*2)/1000))}k");
        }
        return args.ToArray();
    }
}
