global using System;
global using System.Collections.Generic;
global using System.IO;
global using System.Linq;
global using System.Text;
global using System.Text.Json;
global using System.Threading;
global using System.Threading.Tasks;
using System.IO.Pipes;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.Windows;

namespace AlgConvert;

internal record Launch(string[] Files, string? To, bool Tray, bool Wheel = false);
internal record Reply(int Code, string? Message);

internal static class Program
{
    internal static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ALG-CONVERT");
    static readonly string PipeName = "AlgConvert-" + WindowsIdentity.GetCurrent().User!.Value;
    [DllImport("kernel32.dll")] static extern bool AttachConsole(uint pid);

    [STAThread]
    static int Main(string[] args)
    {
        var cli = args.Any(s => s is "--to" or "--help" or "-h");
        if (cli) { AttachConsole(uint.MaxValue); Console.OutputEncoding = Encoding.UTF8; }
        if (args.Any(s => s is "-h" or "--help"))
        {
            Console.WriteLine("alg-convert <file... | *.ext> [--to jpg] [--tray] [--wheel]");
            return 0;
        }
        try
        {
            var request = Parse(args);
            using var mutex = new Mutex(true, @"Local\" + PipeName, out var first);
            if (!first)
            {
                using var client = new NamedPipeClientStream(".", PipeName, PipeDirection.InOut, PipeOptions.CurrentUserOnly);
                client.Connect(15000);
                // The pipe owns its lifetime. Closing the reader before the writer flushes
                // would turn a successful conversion into a "closed pipe" failure.
                using var output = new StreamWriter(client, new UTF8Encoding(false), leaveOpen: true) {AutoFlush = true};
                using var input = new StreamReader(client, leaveOpen: true);
                output.WriteLine(JsonSerializer.Serialize(request));
                var response = JsonSerializer.Deserialize<Reply>(input.ReadLine() ?? "null");
                if (cli && !string.IsNullOrWhiteSpace(response?.Message)) Console.Error.WriteLine(response.Message);
                return response?.Code ?? 1;
            }
            Directory.CreateDirectory(Data);
            var app = new Application {ShutdownMode = ShutdownMode.OnExplicitShutdown};
            var main=new Dashboard(request);
            app.MainWindow=main;
            if(request.Tray||request.Wheel||cli)main.InitializeHidden();
            else main.Show();
            if(!cli)_=Receive(main);
            return app.Run();
        }
        catch (Exception error)
        {
            if (cli) Console.Error.WriteLine(error.Message);
            else MessageBox.Show(error.Message, "ALG-CONVERT", MessageBoxButton.OK, MessageBoxImage.Error);
            return 1;
        }
    }

    static Launch Parse(string[] args)
    {
        var files = new List<string>();
        string? target = null;
        bool tray = false, wheel = false;
        for (var i = 0; i < args.Length; i++)
        {
            string arg = args[i];
            if (arg == "--tray") { tray = true; continue; }
            if (arg == "--wheel") { wheel = true; continue; }
            if (arg == "--to")
            {
                if (++i == args.Length || args[i].Length == 0) throw new ArgumentException("Provide an output format after --to.");
                target = Util.Normalize(args[i]); continue;
            }
            if (arg.IndexOfAny(['*','?']) >= 0)
            {
                var parent = Path.GetDirectoryName(arg);
                files.AddRange(Directory.GetFiles(Path.GetFullPath(string.IsNullOrEmpty(parent) ? "." : parent), Path.GetFileName(arg)));
            }
            else if (File.Exists(arg)) files.Add(Path.GetFullPath(arg));
            else throw new FileNotFoundException($"No such file: {arg}");
        }
        if (wheel && target != null) throw new ArgumentException("--wheel cannot be combined with --to.");
        if (target != null && files.Count == 0) throw new ArgumentException("No input files matched.");
        return new Launch(files.Distinct(StringComparer.OrdinalIgnoreCase).ToArray(), target, tray, wheel);
    }

    static async Task Receive(Dashboard window)
    {
        while (true)
        {
            await using var server = new NamedPipeServerStream(PipeName, PipeDirection.InOut, 1, PipeTransmissionMode.Byte,
                PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
            try
            {
                await server.WaitForConnectionAsync().ConfigureAwait(false);
                using var input = new StreamReader(server, leaveOpen: true);
                using var output = new StreamWriter(server, new UTF8Encoding(false), leaveOpen: true) {AutoFlush = true};
                var request = JsonSerializer.Deserialize<Launch>(await input.ReadLineAsync().WaitAsync(TimeSpan.FromSeconds(10)) ?? "null");
                if (request == null) continue;
                var job = await window.Dispatcher.InvokeAsync(() => window.LaunchAsync(request));
                var reply = await job;
                await output.WriteLineAsync(JsonSerializer.Serialize(reply));
            }
            catch (Exception error) { System.Diagnostics.Debug.WriteLine(error.Message); }
        }
    }
}

internal static class Util
{
    public static string Normalize(string ext) => ext.Trim().TrimStart('.').ToLowerInvariant() switch
    {
        "jpe" or "jpeg" or "jfif" => "jpg", "tif" => "tiff", "htm" => "html", "wave" => "wav", "markdown" => "md", var value => value
    };
    public static string Ext(string name) => Normalize(Path.GetExtension(name));
    public static string Text(this JsonElement item, string key) => item.TryGetProperty(key, out var prop) && prop.ValueKind == JsonValueKind.String ? prop.GetString()! : "";
    public static bool Flag(this JsonElement item, string key) => item.TryGetProperty(key, out var prop) && prop.ValueKind == JsonValueKind.True;
    public static string Token() => Guid.NewGuid().ToString("N");
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
}