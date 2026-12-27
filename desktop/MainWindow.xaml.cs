using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;

namespace ITKIT;

public partial class MainWindow : Window
{
    private readonly LocalServer _server = new();
    private static readonly string StateFile = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ITKit", "window-state.json");

    private sealed class WindowBoundsState
    {
        public double Left { get; set; }
        public double Top { get; set; }
        public double Width { get; set; }
        public double Height { get; set; }
        public bool Maximized { get; set; } = true;
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    public MainWindow()
    {
        InitializeComponent();
        RestoreWindowState();
        try
        {
            using var s = System.Reflection.Assembly.GetExecutingAssembly().GetManifestResourceStream("assets.icon");
            if (s != null) Icon = System.Windows.Media.Imaging.BitmapFrame.Create(s, System.Windows.Media.Imaging.BitmapCreateOptions.None, System.Windows.Media.Imaging.BitmapCacheOption.OnLoad);
        }
        catch { }
        SourceInitialized += ApplyDarkTitleBar;
        Loaded += MainWindow_Loaded;
        Closing += (_, _) =>
        {
            SaveWindowState();
            _server.Dispose();
        };
    }

    private void RestoreWindowState()
    {
        try
        {
            if (!File.Exists(StateFile))
            {
                WindowState = WindowState.Maximized;
                return;
            }
            var st = JsonSerializer.Deserialize<WindowBoundsState>(File.ReadAllText(StateFile));
            if (st == null)
            {
                WindowState = WindowState.Maximized;
                return;
            }

            double vLeft = SystemParameters.VirtualScreenLeft;
            double vTop = SystemParameters.VirtualScreenTop;
            double vWidth = SystemParameters.VirtualScreenWidth;
            double vHeight = SystemParameters.VirtualScreenHeight;

            if (st.Width >= MinWidth && st.Height >= MinHeight)
            {
                Width = Math.Min(st.Width, vWidth);
                Height = Math.Min(st.Height, vHeight);
            }
            if (st.Left >= vLeft - 40 && st.Left < vLeft + vWidth - 80 &&
                st.Top >= vTop - 40 && st.Top < vTop + vHeight - 80)
            {
                WindowStartupLocation = WindowStartupLocation.Manual;
                Left = st.Left;
                Top = st.Top;
            }
            WindowState = st.Maximized ? WindowState.Maximized : WindowState.Normal;
        }
        catch
        {
            WindowState = WindowState.Maximized;
        }
    }

    private void SaveWindowState()
    {
        try
        {
            var bounds = WindowState == WindowState.Normal ? new Rect(Left, Top, Width, Height) : RestoreBounds;
            var st = new WindowBoundsState
            {
                Left = bounds.Left,
                Top = bounds.Top,
                Width = bounds.Width,
                Height = bounds.Height,
                Maximized = WindowState == WindowState.Maximized
            };
            Directory.CreateDirectory(Path.GetDirectoryName(StateFile)!);
            File.WriteAllText(StateFile, JsonSerializer.Serialize(st));
        }
        catch { }
    }

    private void ApplyDarkTitleBar(object sender, EventArgs e)
    {
        try
        {
            var hwnd = new WindowInteropHelper(this).Handle;
            int dark = 1;
            DwmSetWindowAttribute(hwnd, 20, ref dark, sizeof(int)); // DWMWA_USE_IMMERSIVE_DARK_MODE
            int captionColor = 0x00100E0E; // BGR for matte carbon dark titlebar
            DwmSetWindowAttribute(hwnd, 35, ref captionColor, sizeof(int)); // DWMWA_CAPTION_COLOR
            int textColor = 0x00F2EFF6;
            DwmSetWindowAttribute(hwnd, 36, ref textColor, sizeof(int)); // DWMWA_TEXT_COLOR
        }
        catch { }
    }

    private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        try
        {
            var url = _server.Start();
            var userData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ITKit", "WebView2");
            Directory.CreateDirectory(userData);
            var env = await CoreWebView2Environment.CreateAsync(null, userData);
            await Browser.EnsureCoreWebView2Async(env);
            Browser.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
            Browser.CoreWebView2.Settings.IsStatusBarEnabled = false;
            Browser.CoreWebView2.Settings.IsZoomControlEnabled = true;
            Browser.CoreWebView2.Navigate(url);
        }
        catch (Exception ex)
        {
            MessageBox.Show($"ITKit failed to initialize WebView2:\n{ex.Message}", "ITKit v3.6", MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }
}
