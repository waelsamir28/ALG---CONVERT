using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Windows;
using ImageMagick;

namespace AlgConvert;

internal sealed class Engines(Files files, bool unattended, Action<string> notice)
{
    static readonly HttpClient Client = new() {Timeout = TimeSpan.FromMinutes(20)};
    readonly SemaphoreSlim installing = new(1);
    static readonly HashSet<string> OfficeTargets = ["pdf","txt","rtf","doc","docx","odt","html","epub","ppt","pptx","odp","xls","xlsx","csv","ods"];
    static readonly HashSet<string> OfficeInputs = ["docx","doc","odt","ppt","pptx","odp","pps","ppsx","dot","dotx","docm","pptm","pot","potx","rtf","txt","ods","xls","xlsx","csv","xlsb","xlsm"];
    static readonly HashSet<string> MediaTargets = ["mp4","mkv","mov","avi","wmv","mp3","flac","wav","webm","aac","m4a","wma","aiff","ac3","ogg","opus","gif","jpg","png","flv","ogv","mpeg"];
    static readonly HashSet<string> MediaFlags = ["-v","-ss","-t","-i","-map_metadata","-map_chapters","-1","-frames:v","-vn","-b:a","-c:a","-vf","-an","-pix_fmt","-c:v","-crf","-preset","-x265-params","-cpu-used","-r","-ar","-q:a"];
    static string Name(bool office) => office ? "LibreOffice 26.8.3" : "FFmpeg 9.1";
    static string Home(bool office) => Path.Combine(Program.Data, "Engines", Name(office));
    static string Executable(bool office) => Path.Combine(Home(office), office ? @"program\soffice.com" : "ffmpeg.exe");
    public object Status() => new { office = File.Exists(Executable(true)), ffmpeg = File.Exists(Executable(false)) };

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

    public async Task<NativeFile> Run(JsonElement data)
    {
        var input = files.Get(data.Text("token"));
        string ext = Util.Ext(input.Path), target = data.Text("to"), engine = data.Text("engine");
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
        else if (engine == "ffmpeg" && MediaTargets.Contains(target))
        {
            var args = data.GetProperty("args").Deserialize<string[]>()!;
            if (args.Length < 5 || args[^1] != "output." + target || args.Count(a => a == "-i") != 1 ||
                args.Any(a => a.Length > 120 || a.Contains('/') || a.Contains('@') || a.StartsWith('-') && !MediaFlags.Contains(a)))
                throw new ArgumentException("خيارات التحويل غير صالحة.");
            var src = Array.IndexOf(args, "-i") + 1;
            if (src >= args.Length-1 || !args[src].StartsWith("input.")) throw new ArgumentException();
            string exe = await Prepare(false);
            args[src] = input.Path;
            await Execute(exe, directory, ["-nostdin", "-protocol_whitelist", "file,pipe", ..args]);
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

    static async Task Execute(string executable, string directory, string[] args)
    {
        var info = new ProcessStartInfo(executable) {WorkingDirectory = directory, UseShellExecute = false, CreateNoWindow = true};
        foreach (string arg in args) info.ArgumentList.Add(arg);
        using var process = Process.Start(info) ?? throw new IOException("تعذّر تشغيل المحرك.");
        await process.WaitForExitAsync();
        if (process.ExitCode != 0) throw new InvalidDataException($"تعذّر إتمام العملية بواسطة {Path.GetFileName(executable)} ({process.ExitCode}).");
    }

    // Installer traffic is opt-in and separate from conversion. Never send a source path or bytes.
    public async Task<string> Prepare(bool office)
    {
        const string Msi = "https://download.documentfoundation.org/libreoffice/stable/26.8.3/win/x86_64/LibreOffice_26.8.3_Win_x86-64.msi";
        const string Zip = "https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip";
        string hash = office ? "0e6918c273eabbdbbd800ee0dacbbf130a14c13c2e4cec861b06dd59e015bf94" : "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd";
        string name = Name(office);
        string directory = Home(office);
        string exe = Executable(office);
        await installing.WaitAsync();
        try
        {
            if (File.Exists(exe)) return exe;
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
                    await using var body = await Client.GetStreamAsync(office ? Msi : Zip);
                    await body.CopyToAsync(file);
                    file.Position = 0;
                    if (!Convert.ToHexString(await SHA256.HashDataAsync(file)).Equals(hash,StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("تعذّر التأكد من سلامة المحرك.");
                }
                if (office) await Execute(Path.Combine(Environment.SystemDirectory,"msiexec.exe"), staging, ["/a",installer,"/qn","/norestart","TARGETDIR=" + staging]);
                else await Task.Run(() => {
                    using var archive = ZipFile.OpenRead(installer);
                    archive.Entries.Single(e => e.FullName.EndsWith("/bin/ffmpeg.exe",StringComparison.OrdinalIgnoreCase)).ExtractToFile(Path.Combine(staging,"ffmpeg.exe"));
                    archive.Entries.FirstOrDefault(e => e.Name.Equals("LICENSE",StringComparison.OrdinalIgnoreCase))?.ExtractToFile(Path.Combine(staging,"LICENSE"));
                });
                File.Delete(installer);
                if (!File.Exists(Path.Combine(staging,Path.GetRelativePath(directory,exe)))) throw new InvalidDataException("المحرك غير مكتمل. أعد المحاولة.");
                if (Directory.Exists(directory)) throw new IOException("يوجد تثبيت غير مكتمل للمحرك.");
                Directory.Move(staging, directory);
                return exe;
            }
            finally {if (Directory.Exists(staging)) Directory.Delete(staging, true);}
        }
        finally { installing.Release(); }
    }
}