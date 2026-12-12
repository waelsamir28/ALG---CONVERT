using System.Net;
using Microsoft.Web.WebView2.Core;

namespace AlgConvert;

internal record NativeFile(string Name, string Token, long Size, long LastModified);
internal record Source(string Path, string? OutputFolder, bool Watched, long Length, DateTime Created, DateTime Modified);
internal record Destination(Source Input, string Path, bool Overwrite, bool Dates, long Expected, bool Temp);

internal sealed class Files : IDisposable
{
    internal const string Origin = "https://alg-convert.local";
    const string Cors = "Access-Control-Allow-Origin: " + Origin + "\r\nCache-Control: no-store\r\n";
    readonly Dictionary<string, Source> inputs = new();
    readonly Dictionary<string, Destination> outputs = new();
    public readonly string Scratch = Directory.CreateTempSubdirectory("AlgConvert_").FullName;
    public HashSet<string> Allowed = new();
    public string Folder = "";
    public bool Overwrite, KeepDates;

    public string NewWorkFolder() => Directory.CreateDirectory(Path.Combine(Scratch, Util.Token())).FullName;
    public NativeFile Register(string path, string? display = null, string? output = null, bool watch = false)
    {
        var file = new FileInfo(path);
        if (!file.Exists) throw new FileNotFoundException("تعذّر فتح الملف المحدد.");
        var token = Util.Token();
        inputs[token] = new(file.FullName, output, watch, file.Length, file.CreationTimeUtc, file.LastWriteTimeUtc);
        return new NativeFile(display ?? file.Name, token, file.Length, new DateTimeOffset(file.LastWriteTimeUtc).ToUnixTimeMilliseconds());
    }
    public Source Get(string token) => inputs.TryGetValue(token, out var file) ? file : throw new InvalidDataException("انتهت صلاحية الملف. أعد فتحه.");

    // Only accept a leaf name and a capability for a source selected by the user.
    public string Reserve(JsonElement data)
    {
        var source = Get(data.Text("source"));
        var name = data.Text("name");
        var temp = data.Flag("temp");
        if (name.Length is 0 or > 210 || name != Path.GetFileName(name) || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
            !Allowed.Contains(Util.Ext(name)) || (temp && name != "input.png")) throw new InvalidDataException("اسم أو صيغة غير صالحة.");
        var parent = Path.GetDirectoryName(source.Path)!;
        string directory = temp ? NewWorkFolder() : source.Watched ? Path.Combine(parent, "Converted") :
            !string.IsNullOrEmpty(Folder) ? Folder : source.OutputFolder ?? parent;
        var path = Path.GetFullPath(Path.Combine(directory, name));
        if (!Path.GetDirectoryName(path)!.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory)), StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("مسار غير صالح.");
        var token = Util.Token();
        long expected = data.TryGetProperty("length", out var length) ? length.GetInt64() : -1;
        outputs[token] = new(source, path, !temp && !source.Watched && Overwrite && path.Equals(source.Path,StringComparison.OrdinalIgnoreCase), KeepDates && !temp, expected, temp);
        return token;
    }

    static void MoveUnique(string from, ref string target)
    {
        string original = target;
        for (int i = 2; ; i++)
        {
            try { File.Move(from, target, false); return; }
            catch (IOException) when (File.Exists(target))
            {
                target = Path.Combine(Path.GetDirectoryName(original)!, $"{Path.GetFileNameWithoutExtension(original)} ({i}){Path.GetExtension(original)}");
            }
        }
    }
    static bool Unchanged(Source source)
    {
        var info = new FileInfo(source.Path);
        return info.Exists && info.Length == source.Length && info.LastWriteTimeUtc == source.Modified;
    }

    public async Task<string> Commit(JsonElement data)
    {
        var output = Get(data.Text("token"));
        if (!output.Path.StartsWith(Scratch + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException();
        var key = Reserve(data);
        var dest = outputs[key]; outputs.Remove(key);
        string name;
        await using (var stream = File.OpenRead(output.Path)) name = await Write(stream, dest);
        inputs.Remove(data.Text("token"));
        File.Delete(output.Path);
        return name;
    }

    async Task<string> Write(Stream data, Destination dest)
    {
        var source = dest.Input;
        var target = dest.Path;
        string directory = Directory.CreateDirectory(Path.GetDirectoryName(target)!).FullName;
        var temporary = Path.Combine(directory, "." + Util.Token() + ".partial");
        try
        {
            await using (var file = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
            {
                await data.CopyToAsync(file);
                await file.FlushAsync();
                if (file.Length == 0 || dest.Expected >= 0 && file.Length != dest.Expected) throw new IOException("لم يكتمل حفظ الملف.");
            }
            if (dest.Dates)
            {
                File.SetCreationTimeUtc(temporary, source.Created);
                File.SetLastWriteTimeUtc(temporary, source.Modified);
            }
            if (dest.Overwrite && Unchanged(source)) File.Replace(temporary, target, null);
            else MoveUnique(temporary, ref target);
            if (dest.Temp) return Register(target).Token;
            if (source.Watched && Unchanged(source))
            {
                var archive = Directory.CreateDirectory(Path.Combine(Path.GetDirectoryName(source.Path)!, "Archive")).FullName;
                var archived = Path.Combine(archive, Path.GetFileName(source.Path));
                MoveUnique(source.Path, ref archived);
            }
            return target;
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }

    public void Connect(CoreWebView2 view)
    {
        var env = view.Environment;
        view.SetVirtualHostNameToFolderMapping("alg-convert.local", Path.Combine(AppContext.BaseDirectory,"wwwroot"), CoreWebView2HostResourceAccessKind.DenyCors);
        view.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        view.WebResourceRequested += async (_, args) => {
            var url = new Uri(args.Request.Uri);
            if (url.Scheme is "data" or "blob" or "about" || url.GetLeftPart(UriPartial.Authority) == Origin) return;
            var deferral = args.GetDeferral();
            try
            {
                var token = url.AbsolutePath.Trim('/');
                if (url.GetLeftPart(UriPartial.Authority) != "https://io.alg-convert.local") throw new UnauthorizedAccessException();
                if (args.Request.Method == "OPTIONS")
                {
                    args.Response = env.CreateWebResourceResponse(null, 204, "No Content", Cors + "Access-Control-Allow-Methods: GET, POST\r\nAccess-Control-Allow-Headers: Content-Type, Cache-Control\r\n");
                }
                else if (args.Request.Method == "GET")
                {
                    var source = Get(token);
                    var stream = new FileStream(source.Path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
                    args.Response = env.CreateWebResourceResponse(stream, (int)HttpStatusCode.OK, "OK", Cors + "Content-Type: application/octet-stream\r\n");
                }
                else if (args.Request.Method == "POST" && outputs.Remove(token, out var dest))
                {
                    var name = await Write(args.Request.Content ?? throw new InvalidDataException(), dest);
                    args.Response = env.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(name)), 200, "OK", Cors + "Content-Type: text/plain; charset=utf-8\r\n");
                }
                else throw new UnauthorizedAccessException();
            }
            catch (Exception ex)
            {
                System.Diagnostics.Debug.WriteLine(ex.Message);
                args.Response = env.CreateWebResourceResponse(null, 403, "Denied", Cors);
            }
            finally {deferral.Complete();}
        };
    }
    public void Dispose()
    {
        try { Directory.Delete(Scratch, true); } catch (IOException) { }
    }
}