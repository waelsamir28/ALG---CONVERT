using System.Windows.Threading;

namespace AlgConvert;

internal sealed class WatchService(Dispatcher dispatcher, Action<string, string> convert, Action<string> notify) : IDisposable
{
    readonly List<FileSystemWatcher> watchers = new();
    readonly HashSet<string> pending = new(StringComparer.OrdinalIgnoreCase);

    public void Configure(JsonElement folders)
    {
        Dispose();
        foreach (var item in folders.EnumerateArray())
        {
            if (!item.Flag("active")) continue;
            string root = item.Text("name"), target = item.Text("target");
            if (!Directory.Exists(root)) { notify("تعذّر الوصول إلى المجلد " + root); continue; }
            var watcher = new FileSystemWatcher(root) {IncludeSubdirectories = false, NotifyFilter = NotifyFilters.FileName, InternalBufferSize = 65536};
            watchers.Add(watcher);
            watcher.Created += (_, e) => Queue(e.FullPath);
            watcher.Renamed += (_, e) => Queue(e.FullPath);
            watcher.Error += (_, _) => dispatcher.BeginInvoke(() => notify("توقفت مراقبة " + root));
            watcher.EnableRaisingEvents = true;
            void Queue(string path) => dispatcher.BeginInvoke(async () => {
                if (path.EndsWith(".partial", StringComparison.OrdinalIgnoreCase) || !pending.Add(path)) return;
                try
                {
                    long previous = -1;
                    for (var i = 0; i < 240 && watchers.Contains(watcher); i++)
                    {
                        await Task.Delay(1000);
                        if (!File.Exists(path) || !watchers.Contains(watcher)) return;
                        try
                        {
                            using (var file = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.None))
                            {
                                if (previous != file.Length || previous <= 0) {previous = file.Length; continue;}
                            }
                            convert(path,target);
                            return;
                        }
                        catch (IOException) { /* A producer may still have the file open. */ }
                    }
                }
                catch (Exception ex) { notify(ex.Message); }
                finally {pending.Remove(path);}
            });
        }
    }
    public void Dispose()
    {
        foreach (var watcher in watchers) watcher.Dispose();
        watchers.Clear();
    }
}