using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Windows;
using ImageMagick;
using Whisper.net;
using Whisper.net.Ggml;

namespace AlgConvert;

internal sealed class Engines(Files files, bool unattended, Action<string> notice)
{
    static readonly HttpClient Client = new() {Timeout = TimeSpan.FromMinutes(20)};
    readonly SemaphoreSlim installing = new(1);
    static readonly HashSet<string> OfficeTargets = ["pdf","txt","rtf","doc","docx","odt","html","epub","ppt","pptx","odp","xls","xlsx","csv","ods"];
    static readonly HashSet<string> OfficeInputs = ["docx","doc","odt","ppt","pptx","odp","pps","ppsx","dot","dotx","docm","pptm","pot","potx","rtf","txt","ods","xls","xlsx","csv","xlsb","xlsm"];
    static readonly HashSet<string> MediaTargets = ["mp4","mkv","mov","avi","wmv","mp3","flac","wav","webm","aac","m4a","wma","aiff","ac3","ogg","opus","gif","jpg","png","flv","ogv","mpeg","srt","ass","vtt"];
    static readonly HashSet<string> AudioInputs = ["mp3","wav","aac","flac","ogg","m4a","opus","wma","aif","aiff","alac","mka","oga","ac3","eac3","mp2","amr","ape","caf","dts","m4b","ra","spx","tta","voc","wv","gsm"];
    static readonly HashSet<string> VideoInputs = ["mp4","mkv","avi","mov","webm","m4v","mpeg","mpg","wmv","flv","f4v","3gp","3g2","ts","mts","m2ts","divx","m2v","mxf","asf","vob","ogv","rm","rmvb","amv","dv","mjpeg","mjpg","h264","hevc","h265","av1","ivf","y4m","nsv","nut","swf"];
    static readonly HashSet<string> MediaFlags = ["-v","-ss","-t","-i","-map","-c:s","-map_metadata","-map_chapters","-1","-frames:v","-vn","-b:a","-b:v","-maxrate","-bufsize","-c:a","-vf","-an","-pix_fmt","-c:v","-crf","-preset","-x265-params","-cpu-used","-r","-ar","-q:a","-cq","-rc","-global_quality","-look_ahead","-quality","-qp_p_i","-qp_p_b"];
    static string Name(bool office) => office ? "LibreOffice 26.8.3" : "FFmpeg 9.1";
    static string Home(bool office) => Path.Combine(Program.Data, "Engines", Name(office));
    static string Executable(bool office) => Path.Combine(Home(office), office ? @"program\soffice.com" : "ffmpeg.exe");
    static string WhisperModel => Path.Combine(Program.Data, "Engines", "Whisper", "ggml-tiny.bin");
    public object Status() => new { office = File.Exists(Executable(true)), ffmpeg = File.Exists(Executable(false)) && File.Exists(Path.Combine(Home(false),"ffprobe.exe")), whisper = File.Exists(WhisperModel) };

    public async Task<NativeFile> Link(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme is not ("https" or "http") || uri.UserInfo.Length > 0)
            throw new ArgumentException("رابط الملف غير صالح.");
        using var response = await Client.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead);
        response.EnsureSuccessStatusCode();
        string name = Path.GetFileName(uri.LocalPath);
        if (Path.GetExtension(name).Length <= 1) name = response.Content.Headers.ContentType?.MediaType switch
        {
            "image/png" => "image.png", "image/jpeg" => "image.jpg", "image/webp" => "image.webp", "image/gif" => "image.gif",
            "image/avif" => "image.avif", "image/svg+xml" => "image.svg", "application/pdf" => "file.pdf", "video/mp4" => "video.mp4",
            _ => "download.bin"
        };
        var ext = Util.Ext(name);
        if (ext.Length is 0 or > 12 || !ext.All(char.IsAsciiLetterOrDigit)) throw new InvalidDataException("امتداد ملف غير صالح.");
        string local = Path.Combine(files.NewWorkFolder(),"source." + ext);
        await using (var stream = File.Create(local)) await response.Content.CopyToAsync(stream);
        return files.Register(local, name, Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments));
    }

    public async Task<NativeFile> Run(JsonElement data,CancellationToken cancellationToken=default)
    {
        var input = files.Get(data.Text("token"));
        string ext = Util.Ext(input.Path), target = data.Text("to"), engine = data.Text("engine");
        cancellationToken.ThrowIfCancellationRequested();
        var directory = files.NewWorkFolder();
        var output = Path.Combine(directory, "output." + target);
        if (engine == "heic" && ext == "png" && target == "heic")
        {
            var quality = data.GetProperty("quality").GetUInt32();
            await Task.Run(() => {
                using var image = new MagickImage(input.Path);
                image.Quality = Math.Clamp(quality, 1, 100);
                image.Write(output, MagickFormat.Heic);
            });
        }
        else if (engine == "transcribe" && target == "txt" && (AudioInputs.Contains(ext) || VideoInputs.Contains(ext)))
        {
            await Transcribe(input.Path, output, directory, data.Text("language"),cancellationToken);
        }
        else if (engine == "ffmpeg" && MediaTargets.Contains(target))
        {
            var args = data.GetProperty("args").Deserialize<string[]>()!;
            string[]? fallback = data.TryGetProperty("fallbackArgs", out var fallbackJson) ? fallbackJson.Deserialize<string[]>() : null;
            Media.Validate(args,target);
            if (fallback != null) Media.Validate(fallback,target);
            var src = Array.IndexOf(args, "-i") + 1;
            if (src >= args.Length-1 || !args[src].StartsWith("input.")) throw new ArgumentException();
            string exe = await Prepare(false,cancellationToken);
            double maxMB = data.TryGetProperty("maxMB", out var maxSize) ? maxSize.GetDouble() : 0;
            if (maxMB > 0)
            {
                var duration = await Media.Duration(Path.Combine(Path.GetDirectoryName(exe)!,"ffprobe.exe"),directory,input.Path,cancellationToken);
                args = Media.LimitBitrate(args,target,maxMB,duration);
                if (fallback != null) fallback = Media.LimitBitrate(fallback,target,maxMB,duration);
            }
            args[src] = input.Path;
            if (fallback != null && args.Any(Media.Hardware))
            {
                try { await Execute(exe,directory,["-nostdin","-protocol_whitelist","file,pipe",..args],cancellationToken); }
                catch {
                    if (File.Exists(output)) File.Delete(output);
                    int fallbackSource = Array.IndexOf(fallback,"-i")+1;
                    fallback[fallbackSource] = input.Path;
                    await Execute(exe,directory,["-nostdin","-protocol_whitelist","file,pipe",..fallback],cancellationToken);
                }
            }
            else await Execute(exe,directory,["-nostdin","-protocol_whitelist","file,pipe",..args],cancellationToken);
        }
        else if (engine == "office" && OfficeTargets.Contains(target) && OfficeInputs.Contains(ext))
        {
            string exe = await Prepare(true);
            string copy = Path.Combine(directory,"output." + ext);
            await Task.Run(() => File.Copy(input.Path,copy));
            string save = Directory.CreateDirectory(Path.Combine(directory,"out")).FullName;
            output = Path.Combine(save,"output."+target);
            string profile = new Uri(Path.Combine(directory, "profile")).AbsoluteUri;
            await Execute(exe, directory, ["-env:UserInstallation=" + profile,"--headless","--norestore","--nologo","--nodefault","--convert-to", target, "--outdir", save, copy]);
        }
        else throw new InvalidDataException("المحرك لا يدعم هذه الصيغة.");
        if (!File.Exists(output) || new FileInfo(output).Length == 0) throw new InvalidDataException("لم ينتج المحرك ملفًا صالحًا.");
        return files.Register(output);
    }

    static async Task Execute(string executable, string directory, string[] args,CancellationToken cancellationToken=default)
    {
        var info = new ProcessStartInfo(executable) {WorkingDirectory = directory, UseShellExecute = false, CreateNoWindow = true};
        foreach (string arg in args) info.ArgumentList.Add(arg);
        using var process = Process.Start(info) ?? throw new IOException("تعذّر تشغيل المحرك.");
        try {await process.WaitForExitAsync(cancellationToken);}
        catch(OperationCanceledException)
        {
            try {process.Kill(true);} catch(InvalidOperationException){}
            await process.WaitForExitAsync();
            throw;
        }
        if (process.ExitCode != 0) throw new InvalidDataException($"تعذّر إتمام العملية بواسطة {Path.GetFileName(executable)} ({process.ExitCode}).");
    }

    public async Task<string> PrepareWhisper(CancellationToken cancellationToken=default)
    {
        // FFmpeg is used only to make an uncompressed, mono 16 kHz WAV for Whisper.
        await Prepare(false,cancellationToken);
        const string modelUrl = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin";
        const string expectedSha1 = "bd577a113a864445d4c299885e0cb97d4ba92b5f";
        string folder = Path.GetDirectoryName(WhisperModel)!;
        Directory.CreateDirectory(folder);
        if (File.Exists(WhisperModel))
        {
            await using var existing = File.OpenRead(WhisperModel);
            if (Convert.ToHexString(await SHA1.HashDataAsync(existing)).Equals(expectedSha1,StringComparison.OrdinalIgnoreCase)) return WhisperModel;
            File.Delete(WhisperModel);
        }
        if (unattended) throw new InvalidOperationException("جهّز نموذج Whisper الصغير أولًا من الإعدادات.");
        if (MessageBox.Show("يتطلب التفريغ تنزيل نموذج Whisper الصغير (نحو 75 ميغابايت) من مستودع whisper.cpp الرسمي. سيبقى النموذج على هذا الجهاز ولن تُرفع التسجيلات. هل تريد المتابعة؟",
            "ALG-CONVERT · Whisper",MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No,MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign) != MessageBoxResult.Yes)
            throw new OperationCanceledException("أُلغي تنزيل نموذج Whisper.");
        notice("جارٍ تنزيل نموذج Whisper المحلي والتحقق من بصمته…");
        string partial = WhisperModel + "." + Util.Token() + ".partial";
        try
        {
            using var response = await Client.GetAsync(modelUrl,HttpCompletionOption.ResponseHeadersRead,cancellationToken);
            response.EnsureSuccessStatusCode();
            long? length = response.Content.Headers.ContentLength;
            if (length is < 50_000_000 or > 120_000_000) throw new InvalidDataException("حجم نموذج Whisper غير متوقع.");
            await using (var source = await response.Content.ReadAsStreamAsync(cancellationToken))
            await using (var destination = new FileStream(partial,FileMode.CreateNew,FileAccess.Write,FileShare.None,81920,true))
                await source.CopyToAsync(destination,cancellationToken);
            await using var downloaded = File.OpenRead(partial);
            if (!Convert.ToHexString(await SHA1.HashDataAsync(downloaded,cancellationToken)).Equals(expectedSha1,StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("فشل التحقق من بصمة نموذج Whisper. لم يُثبّت الملف.");
            File.Move(partial,WhisperModel,true);
            return WhisperModel;
        }
        finally {if(File.Exists(partial)) File.Delete(partial);}
    }

    async Task Transcribe(string input, string output, string directory, string language,CancellationToken cancellationToken)
    {
        string model = await PrepareWhisper(cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();
        string ffmpeg = Executable(false);
        string wave = Path.Combine(directory,"speech.wav");
        await Execute(ffmpeg,directory,["-nostdin","-v","error","-i",input,"-vn","-ac","1","-ar","16000","-c:a","pcm_s16le","-f","wav",wave],cancellationToken);
        using var factory = WhisperFactory.FromPath(model);
        var builder = factory.CreateBuilder().WithThreads(Math.Clamp(Environment.ProcessorCount/2,1,8));
        builder = language switch {"auto" => builder.WithLanguageDetection(), "ar-EG" or "ar" => builder.WithLanguage("ar"), "en" => builder.WithLanguage("en"), _ => builder.WithLanguage("ar")};
        await using var processor = builder.Build();
        await using var stream = File.OpenRead(wave);
        var text = new StringBuilder();
        await foreach (var segment in processor.ProcessAsync(stream,cancellationToken)) text.AppendLine(segment.Text.Trim());
        if (text.ToString().Trim().Length == 0) throw new InvalidDataException("لم يُعثر على كلام واضح. جرّب تسجيلًا أوضح أو لغة أخرى.");
        await File.WriteAllTextAsync(output,text.ToString(),new UTF8Encoding(false),cancellationToken);
    }

    // Installer traffic is opt-in and separate from conversion. Never send a source path or bytes.
    public async Task<string> Prepare(bool office,CancellationToken cancellationToken=default)
    {
        const string Msi = "https://download.documentfoundation.org/libreoffice/stable/26.8.3/win/x86_64/LibreOffice_26.8.3_Win_x86-64.msi";
        const string Zip = "https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip";
        string hash = office ? "0e6918c273eabbdbbd800ee0dacbbf130a14c13c2e4cec861b06dd59e015bf94" : "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd";
        string name = Name(office);
        string directory = Home(office);
        string exe = Executable(office);
        await installing.WaitAsync(cancellationToken);
        try
        {
            string probe = Path.Combine(Home(false),"ffprobe.exe");
            if (File.Exists(exe) && (office || File.Exists(probe))) return exe;
            if (unattended) throw new InvalidOperationException($"جهّز محرك {name} أولًا من الواجهة.");
            var prompt = $"تتطلب هذه الصيغة تنزيل {name} مرة واحدة من المصدر الرسمي. لن تُرسل أي ملفات شخصية. هل تريد المتابعة؟";
            if (MessageBox.Show(prompt,"ALG-CONVERT",MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No,MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign) != MessageBoxResult.Yes)
                throw new OperationCanceledException("أُلغي تنزيل المحرك.");
            notice("جارٍ تجهيز " + name);
            var staging = Directory.CreateDirectory(directory + "-" + Util.Token()).FullName;
            try
            {
                string installer = Path.Combine(files.NewWorkFolder(),office ? "Office.msi" : "FFmpeg.zip");
                await using (var file = File.Create(installer))
                {
                    await using var body = await Client.GetStreamAsync(office ? Msi : Zip,cancellationToken);
                    await body.CopyToAsync(file,cancellationToken);
                    file.Position = 0;
                    if (!Convert.ToHexString(await SHA256.HashDataAsync(file,cancellationToken)).Equals(hash,StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("تعذّر التأكد من سلامة المحرك.");
                }
                if (office) await Execute(Path.Combine(Environment.SystemDirectory,"msiexec.exe"), staging, ["/a",installer,"/qn","/norestart","TARGETDIR=" + staging]);
                else await Task.Run(() => {
                    using var archive = ZipFile.OpenRead(installer);
                    archive.Entries.Single(e => e.FullName.EndsWith("/bin/ffmpeg.exe",StringComparison.OrdinalIgnoreCase)).ExtractToFile(Path.Combine(staging,"ffmpeg.exe"));
                    archive.Entries.Single(e => e.FullName.EndsWith("/bin/ffprobe.exe",StringComparison.OrdinalIgnoreCase)).ExtractToFile(Path.Combine(staging,"ffprobe.exe"));
                    archive.Entries.FirstOrDefault(e => e.Name.Equals("LICENSE",StringComparison.OrdinalIgnoreCase))?.ExtractToFile(Path.Combine(staging,"LICENSE"));
                });
                File.Delete(installer);
                if (!File.Exists(Path.Combine(staging,Path.GetRelativePath(directory,exe)))) throw new InvalidDataException("المحرك غير مكتمل. أعد المحاولة.");
                if (File.Exists(exe))
                {
                    if (!office) File.Copy(Path.Combine(staging,"ffprobe.exe"),Path.Combine(directory,"ffprobe.exe"),true);
                    return exe;
                }
                if (Directory.Exists(directory)) throw new IOException("يوجد تثبيت غير مكتمل للمحرك.");
                Directory.Move(staging, directory);
                return exe;
            }
            finally {if (Directory.Exists(staging)) Directory.Delete(staging, true);}
        }
        finally { installing.Release(); }
    }
}