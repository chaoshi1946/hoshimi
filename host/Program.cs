using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Linq;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Hoshimi;

internal static class Program
{
    private const string MutexName = @"Local\HoshimiLauncher_9C4E2A";
    private static Mutex? _mutex;

    [STAThread]
    private static void Main()
    {
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => LogFatal(e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => LogFatal(e.ExceptionObject as Exception);

        _mutex = new Mutex(true, MutexName, out bool createdNew);
        if (!createdNew)
        {
            ActivateExistingWindow();
            return;
        }

        try
        {
            Application.Run(new LauncherForm());
        }
        finally
        {
            try { _mutex.ReleaseMutex(); } catch { }
            _mutex.Dispose();
        }
    }

    private static void ActivateExistingWindow()
    {
        try
        {
            foreach (Process process in Process.GetProcessesByName("Hoshimi"))
            {
                if (process.MainWindowHandle != IntPtr.Zero)
                {
                    ShowWindow(process.MainWindowHandle, 9); // SW_RESTORE
                    SetForegroundWindow(process.MainWindowHandle);
                    break;
                }
            }
        }
        catch { }
    }

    private static void LogFatal(Exception? exception)
    {
        if (exception == null) return;
        try
        {
            string? processPath = Environment.ProcessPath;
            string appDir = processPath == null ? AppContext.BaseDirectory : Path.GetDirectoryName(processPath) ?? AppContext.BaseDirectory;
            string logs = Path.Combine(appDir, "data", "logs");
            Directory.CreateDirectory(logs);
            File.AppendAllText(
                Path.Combine(logs, "host.log"),
                $"[{DateTimeOffset.Now:O}] {exception}{Environment.NewLine}{Environment.NewLine}",
                Encoding.UTF8);
        }
        catch { }
    }

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);
}

internal sealed class LauncherForm : Form
{
    private const string AppTitle = "星见 · Galgame Library";
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMilliseconds(900) };

    private readonly string _appDir;
    private Process? _server;
    private bool _ownsServer;
    private WebView2? _webView;
    private int _port;
    private bool _isFullscreen = false;
    private bool _lightTheme;
    private Rectangle _windowedBounds = new Rectangle(0, 0, 1500, 900);
    private Panel? _titleBar;
    private Label? _sidebarButton;
    private Button? _appMenuButton;
    private Button? _editMenuButton;
    private Button? _minimizeButton;
    private Button? _maximizeButton;
    private Button? _closeButton;
    private PopupMenuForm? _titleMenu;
    private long _lastTitleBarClickTick;
    private Point _lastTitleBarClickPoint;
    private Panel? _leftResizeGrip;
    private Panel? _rightResizeGrip;
    private Panel? _bottomResizeGrip;

    public LauncherForm()
    {
        _appDir = Path.GetDirectoryName(Environment.ProcessPath) ?? AppContext.BaseDirectory;

        Rectangle work = (Screen.PrimaryScreen ?? Screen.AllScreens[0]).WorkingArea;
        int initialWidth = Math.Min(1500, Math.Max(1000, work.Width - 220));
        int initialHeight = Math.Min(900, Math.Max(640, work.Height - 140));
        _windowedBounds = new Rectangle(0, 0, initialWidth, initialHeight);

        Text = AppTitle;
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.None;
        WindowState = FormWindowState.Normal;
        ClientSize = new Size(initialWidth, initialHeight);
        MinimumSize = new Size(1000, 640);
        Padding = new Padding(1);
        KeyPreview = true;
        BackColor = Color.FromArgb(5, 6, 11);
        ForeColor = Color.FromArgb(238, 240, 248);
        AutoScaleMode = AutoScaleMode.Dpi;
        DoubleBuffered = true;
        try
        {
            Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!) ?? SystemIcons.Application;
        }
        catch
        {
            Icon = SystemIcons.Application;
        }

        BuildTitleBar();
        Resize += (_, _) =>
        {
            UpdateWindowChrome();
            LayoutResizeGrips();
            ApplyWindowShape();
            bool wantsPaddingZero = IsMaximizedState;
            if ((Padding.Left != 0) == wantsPaddingZero) ApplyWindowChromeState();
        };

        Shown += async (_, _) =>
        {
            ApplyWindowTheme(false);
            BeginInvoke(new Action(() => ApplyWindowTheme(_lightTheme)));
            ActiveControl = null;
            _windowedBounds = Bounds;
            Microsoft.Win32.SystemEvents.DisplaySettingsChanged += (_, _) =>
            {
                if (IsDisposed) return;
                BeginInvoke(new Action(EnsureWindowOnScreen));
            };
            await StartAsync();
        };
    }

    private void BuildTitleBar()
    {
        Panel bar = new Panel
        {
            Dock = DockStyle.Top,
            Height = 46,
            BackColor = Color.FromArgb(9, 11, 20),
            Padding = new Padding(4, 0, 4, 0)
        };
        _titleBar = bar;
        bar.Paint += PaintTitleBar;

        FlowLayoutPanel left = new FlowLayoutPanel
        {
            Dock = DockStyle.Left,
            AutoSize = true,
            AutoSizeMode = AutoSizeMode.GrowAndShrink,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = false,
            BackColor = Color.Transparent,
            Margin = Padding.Empty,
            Padding = new Padding(0, 7, 0, 0)
        };

        _sidebarButton = new Label
        {
            Width = 34,
            Height = 32,
            AutoSize = false,
            BackColor = Color.Transparent,
            ForeColor = Color.FromArgb(210, 214, 228),
            Cursor = Cursors.Hand,
            Text = "",
            AccessibleName = "展开 / 收起侧边栏",
            Margin = new Padding(2, 0, 2, 0)
        };
        _sidebarButton.Paint += DrawPanelIcon;
        _sidebarButton.Click += (_, _) => ToggleSidebar();

        _appMenuButton = MakeTitleButton("应用", 48);
        _editMenuButton = MakeTitleButton("编辑", 48);
        _appMenuButton.Click += (_, _) => ShowTitleMenu(_appMenuButton, AppMenuEntries());
        _editMenuButton.Click += (_, _) => ShowTitleMenu(_editMenuButton, EditMenuEntries());

        left.Controls.Add(_sidebarButton);
        left.Controls.Add(_appMenuButton);
        left.Controls.Add(_editMenuButton);
        bar.Controls.Add(left);

        FlowLayoutPanel right = new FlowLayoutPanel
        {
            Dock = DockStyle.Right,
            Width = 124,
            FlowDirection = FlowDirection.RightToLeft,
            WrapContents = false,
            BackColor = Color.Transparent,
            Margin = Padding.Empty,
            Padding = new Padding(0, 7, 0, 0)
        };
        _closeButton = MakeWindowButton("\uE8BB", 42, "关闭");
        _maximizeButton = MakeWindowButton("\uE922", 40, "最大化");
        _minimizeButton = MakeWindowButton("\uE921", 40, "最小化");
        _closeButton.FlatAppearance.MouseOverBackColor = Color.FromArgb(196, 43, 28);
        _closeButton.FlatAppearance.MouseDownBackColor = Color.FromArgb(150, 30, 20);
        _closeButton.MouseEnter += (_, _) => _closeButton.ForeColor = Color.White;
        _closeButton.MouseLeave += (_, _) => _closeButton.ForeColor = _lightTheme
            ? Color.FromArgb(43, 36, 51)
            : Color.FromArgb(238, 240, 248);
        _closeButton.Click += (_, _) => Close();
        _maximizeButton.Click += (_, _) => ToggleMaximize();
        _minimizeButton.Click += (_, _) => WindowState = FormWindowState.Minimized;
        right.Controls.Add(_closeButton);
        right.Controls.Add(_maximizeButton);
        right.Controls.Add(_minimizeButton);
        bar.Controls.Add(right);

        bar.MouseDown += TitleBarMouseDown;

        Controls.Add(bar);
    }

    private void PaintTitleBar(object? sender, PaintEventArgs e)
    {
        if (sender is not Panel bar) return;
        if (bar.ClientSize.Width <= 0 || bar.ClientSize.Height <= 0) return;
        try
        {
            Color start = _lightTheme ? Color.FromArgb(250, 247, 240) : Color.FromArgb(15, 17, 32);
            Color end = _lightTheme ? Color.FromArgb(242, 236, 226) : Color.FromArgb(7, 9, 17);
            Color border = _lightTheme ? Color.FromArgb(225, 217, 207) : Color.FromArgb(29, 33, 50);
            Color accent = _lightTheme ? Color.FromArgb(226, 219, 238) : Color.FromArgb(44, 49, 73);
            using (LinearGradientBrush brush = new LinearGradientBrush(bar.ClientRectangle, start, end, 0F))
            {
                e.Graphics.FillRectangle(brush, bar.ClientRectangle);
            }
            using (Pen accentPen = new Pen(accent, 1F))
            {
                e.Graphics.DrawLine(accentPen, 0, 0, bar.Width, 0);
            }
            using Pen borderPen = new Pen(border, 1F);
            e.Graphics.DrawLine(borderPen, 0, bar.Height - 1, bar.Width, bar.Height - 1);
        }
        catch
        {
            // A transient zero-sized paint must never terminate the window.
        }
    }

    private Button MakeTitleButton(string text, int width)
    {
        RoundedButton button = new RoundedButton
        {
            Text = text,
            Width = width,
            Height = 32,
            FlatStyle = FlatStyle.Flat,
            FlatAppearance =
            {
                BorderSize = 0,
                MouseOverBackColor = Color.Transparent,
                MouseDownBackColor = Color.Transparent
            },
            BackColor = Color.Transparent,
            ForeColor = Color.FromArgb(210, 214, 228),
            Font = new Font("Microsoft YaHei UI", 10F, FontStyle.Regular),
            Cursor = Cursors.Hand,
            TabStop = false,
            UseVisualStyleBackColor = false,
            Margin = new Padding(2, 0, 2, 0),
            CornerRadius = 8
        };
        button.GotFocus += (_, _) =>
        {
            BeginInvoke(new Action(() =>
            {
                if (_titleMenu == null) ActiveControl = null;
            }));
        };
        return button;
    }

    private void DrawPanelIcon(object? sender, PaintEventArgs e)
    {
        if (sender is not Control button) return;
        Rectangle box = new Rectangle(
            (button.ClientSize.Width - 16) / 2,
            (button.ClientSize.Height - 14) / 2,
            16,
            14);
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        using Pen pen = new Pen(button.ForeColor, 1.35F);
        using GraphicsPath path = new GraphicsPath();
        path.AddArc(box.Left, box.Top, 4, 4, 180, 90);
        path.AddArc(box.Right - 4, box.Top, 4, 4, 270, 90);
        path.AddArc(box.Right - 4, box.Bottom - 4, 4, 4, 0, 90);
        path.AddArc(box.Left, box.Bottom - 4, 4, 4, 90, 90);
        path.CloseFigure();
        e.Graphics.DrawPath(pen, path);
        e.Graphics.DrawLine(pen, box.Left + 5, box.Top + 1, box.Left + 5, box.Bottom - 1);
    }

    private Button MakeWindowButton(string glyph, int width, string accessible)
    {
        Button button = MakeTitleButton(glyph, width);
        button.Font = new Font("Segoe Fluent Icons", 9.5F, FontStyle.Regular, GraphicsUnit.Point);
        button.AccessibleName = accessible;
        button.Margin = new Padding(0);
        return button;
    }

    private List<MenuEntry> AppMenuEntries()
    {
        return new List<MenuEntry>
        {
            new MenuEntry("关于 星见", "", () => MessageBox.Show(this,
                "星见 · Galgame Library\n版本 1.1.0",
                "关于 星见",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information)),
            MenuEntry.Separator,
            new MenuEntry("退出", "", () => Close())
        };
    }

    private List<MenuEntry> EditMenuEntries()
    {
        return new List<MenuEntry>
        {
            new MenuEntry("撤销", "Ctrl+Z", () => RunWebEdit("undo")),
            new MenuEntry("重做", "Ctrl+Y", () => RunWebEdit("redo")),
            MenuEntry.Separator,
            new MenuEntry("剪切", "Ctrl+X", () => RunWebEdit("cut")),
            new MenuEntry("复制", "Ctrl+C", () => RunWebEdit("copy")),
            new MenuEntry("粘贴", "Ctrl+V", () => RunWebEdit("paste")),
            new MenuEntry("删除", "Delete", () => RunWebEdit("delete")),
            new MenuEntry("全选", "Ctrl+A", () => RunWebEdit("selectAll"))
        };
    }

    private void ShowTitleMenu(Button anchor, List<MenuEntry> entries)
    {
        if (_titleMenu != null)
        {
            _titleMenu.Close();
            _titleMenu = null;
        }
        PopupMenuForm menu = new PopupMenuForm(entries, _lightTheme);
        _titleMenu = menu;
        menu.FormClosed += (_, _) =>
        {
            if (ReferenceEquals(_titleMenu, menu)) _titleMenu = null;
            ActiveControl = null;
        };

        Point anchorPoint = anchor.PointToScreen(new Point(0, anchor.Height + 4));
        Screen screen = Screen.FromPoint(anchorPoint);
        Rectangle area = screen.WorkingArea;
        int x = Math.Max(area.Left, Math.Min(anchorPoint.X, area.Right - menu.Width));
        int y = anchorPoint.Y;
        if (y + menu.Height > area.Bottom)
            y = anchor.PointToScreen(new Point(0, -menu.Height - 4)).Y;
        y = Math.Max(area.Top, Math.Min(y, area.Bottom - menu.Height));
        menu.StartPosition = FormStartPosition.Manual;
        menu.Location = new Point(x, y);
        menu.Show(this);
        menu.Activate();
    }

    private void BeginNativeResize(int hit)
    {
        ReleaseCapture();
        SendMessage(Handle, 0xA1, (IntPtr)hit, IntPtr.Zero);
    }

    private void CreateResizeGrips()
    {
        _leftResizeGrip = CreateResizeGrip(Cursors.SizeWE, 10);
        _rightResizeGrip = CreateResizeGrip(Cursors.SizeWE, 11);
        _bottomResizeGrip = CreateResizeGrip(Cursors.SizeNS, 15);
        LayoutResizeGrips();
    }

    private Panel CreateResizeGrip(Cursor cursor, int hit)
    {
        Panel grip = new Panel
        {
            BackColor = BackColor,
            Cursor = cursor,
            TabStop = false
        };
        grip.MouseDown += (_, e) =>
        {
            if (e.Button == MouseButtons.Left) BeginNativeResize(hit);
        };
        Controls.Add(grip);
        grip.BringToFront();
        return grip;
    }

    private void LayoutResizeGrips()
    {
        int width = ClientSize.Width;
        int height = ClientSize.Height;
        bool visible = !IsMaximizedState && WindowState == FormWindowState.Normal;
        if (_leftResizeGrip != null)
        {
            _leftResizeGrip.Bounds = new Rectangle(0, 0, 5, height);
            _leftResizeGrip.Visible = visible;
        }
        if (_rightResizeGrip != null)
        {
            _rightResizeGrip.Bounds = new Rectangle(Math.Max(0, width - 5), 0, 5, height);
            _rightResizeGrip.Visible = visible;
        }
        if (_bottomResizeGrip != null)
        {
            _bottomResizeGrip.Bounds = new Rectangle(0, Math.Max(0, height - 5), width, 5);
            _bottomResizeGrip.Visible = visible;
        }
    }

    private async void RunWebEdit(string command)
    {
        try
        {
            if (_webView?.CoreWebView2 == null) return;
            _webView.Focus();
            await _webView.CoreWebView2.ExecuteScriptAsync("document.execCommand('" + command + "')");
        }
        catch { }
    }

    private void ToggleSidebar()
    {
        try
        {
            _webView?.CoreWebView2?.PostWebMessageAsJson("{\"type\":\"hoshimi-host\",\"action\":\"toggle-sidebar\"}");
        }
        catch { }
    }

    private void TitleBarMouseDown(object? sender, MouseEventArgs e)
    {
        if (e.Button != MouseButtons.Left) return;
        long now = Environment.TickCount64;
        Size doubleClickSize = SystemInformation.DoubleClickSize;
        bool doubleClick = _lastTitleBarClickTick != 0
            && now - _lastTitleBarClickTick <= SystemInformation.DoubleClickTime
            && Math.Abs(e.X - _lastTitleBarClickPoint.X) <= doubleClickSize.Width / 2
            && Math.Abs(e.Y - _lastTitleBarClickPoint.Y) <= doubleClickSize.Height / 2;
        if (doubleClick)
        {
            _lastTitleBarClickTick = 0;
            ToggleMaximize();
            return;
        }
        _lastTitleBarClickTick = now;
        _lastTitleBarClickPoint = e.Location;
        if (IsMaximizedState)
        {
            Rectangle saved = ClampWindowedBounds(_windowedBounds);
            Point current = Cursor.Position;
            double ratio = Bounds.Width > 0
                ? Math.Clamp((current.X - Bounds.Left) / (double)Bounds.Width, 0d, 1d)
                : 0.5d;
            int left = current.X - (int)Math.Round(saved.Width * ratio);
            int top = current.Y - 23;
            RestoreFromMaximize();
            Bounds = ClampWindowedBounds(new Rectangle(left, top, saved.Width, saved.Height));
        }
        else
        {
            _windowedBounds = Bounds;
        }
        ReleaseCapture();
        SendMessage(Handle, 0xA1, (IntPtr)0x2, IntPtr.Zero);
        ApplySnapAfterDrag();
    }

    private void ApplySnapAfterDrag()
    {
        if (WindowState != FormWindowState.Normal) return;
        Screen screen = Screen.FromPoint(Cursor.Position);
        Rectangle work = screen.WorkingArea;
        Point point = Cursor.Position;
        const int threshold = 8;

        if (point.Y <= work.Top + threshold)
        {
            MaximizeToWorkArea(screen, preserveSavedBounds: true);
            return;
        }
        if (point.X <= work.Left + threshold)
        {
            Bounds = new Rectangle(work.Left, work.Top, work.Width / 2, work.Height);
            return;
        }
        if (point.X >= work.Right - threshold)
        {
            Bounds = new Rectangle(work.Left + work.Width / 2, work.Top, work.Width / 2, work.Height);
        }
    }

    private void MaximizeToWorkArea(Screen? screen = null, bool preserveSavedBounds = false)
    {
        if (WindowState == FormWindowState.Maximized) return;
        _windowedBounds = ClampWindowedBounds(preserveSavedBounds ? _windowedBounds : Bounds);
        WindowState = FormWindowState.Maximized;
        ApplyWindowChromeState();
    }

    private Screen ScreenFromWindowedBounds()
    {
        return ScreenForBounds(_windowedBounds);
    }

    private void RestoreFromMaximize()
    {
        if (WindowState == FormWindowState.Maximized)
            WindowState = FormWindowState.Normal;
        _windowedBounds = ClampWindowedBounds(_windowedBounds);
        if (_windowedBounds.Width > 0 && _windowedBounds.Height > 0)
            Bounds = _windowedBounds;
        ApplyWindowChromeState();
    }

    private static Screen ScreenForBounds(Rectangle bounds)
    {
        Screen? screen = Screen.AllScreens
            .Select(candidate => new
            {
                Screen = candidate,
                Intersection = Rectangle.Intersect(candidate.WorkingArea, bounds)
            })
            .Where(item => item.Intersection.Width >= 80 && item.Intersection.Height >= 80)
            .OrderByDescending(item => item.Intersection.Width * item.Intersection.Height)
            .Select(item => item.Screen)
            .FirstOrDefault();
        return screen ?? Screen.PrimaryScreen ?? Screen.AllScreens[0];
    }

    private Rectangle ClampWindowedBounds(Rectangle bounds)
    {
        Screen screen = ScreenForBounds(bounds);
        Rectangle area = screen.WorkingArea;
        int width = Math.Max(1000, Math.Min(area.Width, bounds.Width));
        int height = Math.Max(640, Math.Min(area.Height, bounds.Height));
        int x = Math.Clamp(bounds.X, area.Left, Math.Max(area.Left, area.Right - width));
        int y = Math.Clamp(bounds.Y, area.Top, Math.Max(area.Top, area.Bottom - height));
        return new Rectangle(x, y, width, height);
    }

    private void EnsureWindowOnScreen()
    {
        if (WindowState != FormWindowState.Normal) return;
        Rectangle current = Bounds;
        bool visible = Screen.AllScreens.Any(screen =>
        {
            Rectangle intersection = Rectangle.Intersect(screen.WorkingArea, current);
            return intersection.Width >= 80 && intersection.Height >= 80;
        });
        if (visible) return;
        _windowedBounds = ClampWindowedBounds(current);
        Bounds = _windowedBounds;
    }

    private void ToggleMaximize()
    {
        if (WindowState == FormWindowState.Maximized)
            RestoreFromMaximize();
        else
            MaximizeToWorkArea();
    }

    private bool IsMaximizedState => WindowState == FormWindowState.Maximized;

    private void ApplyWindowChromeState()
    {
        try
        {
            Padding = IsMaximizedState ? new Padding(0) : new Padding(1);
            ApplyDwmTheme(_lightTheme);
        }
        catch { }
        ApplyWindowShape();
        LayoutResizeGrips();
        UpdateWindowChrome();
    }

    private void ApplyWindowShape()
    {
        if (!IsHandleCreated) return;
        if (WindowState == FormWindowState.Minimized) return;
        if (IsMaximizedState)
        {
            Region = null;
            return;
        }
        if (Width < 8 || Height < 8) return;
        try
        {
            const float radius = 12F;
            float diameter = radius * 2F;
            using GraphicsPath path = new GraphicsPath();
            path.AddArc(0, 0, diameter, diameter, 180, 90);
            path.AddArc(Width - diameter, 0, diameter, diameter, 270, 90);
            path.AddArc(Width - diameter, Height - diameter, diameter, diameter, 0, 90);
            path.AddArc(0, Height - diameter, diameter, diameter, 90, 90);
            path.CloseFigure();
            Region next = new Region(path);
            Region? previous = Region;
            Region = next;
            previous?.Dispose();
        }
        catch { }
    }

    private void UpdateWindowChrome()
    {
        if (_maximizeButton == null) return;
        bool maximized = IsMaximizedState;
        _maximizeButton.Text = maximized ? "\uE923" : "\uE922";
        _maximizeButton.AccessibleName = maximized ? "还原" : "最大化";
    }

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    private struct MINMAXINFO
    {
        public Point ptReserved;
        public Point ptMaxSize;
        public Point ptMaxPosition;
        public Point ptMinTrackSize;
        public Point ptMaxTrackSize;
    }

    private void SetFullscreen(bool fullscreen)
    {
        if (fullscreen)
        {
            if (!_isFullscreen && WindowState == FormWindowState.Normal)
                _windowedBounds = Bounds;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Normal;
            Screen screen = Screen.FromControl(this) ?? Screen.PrimaryScreen!;
            Bounds = screen.Bounds;
            _isFullscreen = true;
            Activate();
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            WindowState = FormWindowState.Normal;
            if (_windowedBounds.Width >= 900 && _windowedBounds.Height >= 600)
            {
                Bounds = _windowedBounds;
            }
            else
            {
                ClientSize = new Size(1600, 1000);
                CenterToScreen();
            }
            _isFullscreen = false;
            Activate();
        }
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        return base.ProcessCmdKey(ref msg, keyData);
    }

    private static int HitTestClient(Point point, Size clientSize)
    {
        const int HTLEFT = 10;
        const int HTRIGHT = 11;
        const int HTTOP = 12;
        const int HTTOPLEFT = 13;
        const int HTTOPRIGHT = 14;
        const int HTBOTTOM = 15;
        const int HTBOTTOMLEFT = 16;
        const int HTBOTTOMRIGHT = 17;
        const int edge = 8;
        bool left = point.X <= edge;
        bool right = point.X >= clientSize.Width - edge;
        bool top = point.Y <= edge;
        bool bottom = point.Y >= clientSize.Height - edge;
        if (top && left) return HTTOPLEFT;
        if (top && right) return HTTOPRIGHT;
        if (bottom && left) return HTBOTTOMLEFT;
        if (bottom && right) return HTBOTTOMRIGHT;
        if (left) return HTLEFT;
        if (right) return HTRIGHT;
        if (top) return HTTOP;
        if (bottom) return HTBOTTOM;
        return 0;
    }

    protected override void WndProc(ref Message m)
    {
        const int WM_GETMINMAXINFO = 0x24;
        const int WM_NCHITTEST = 0x84;
        const int WM_NCLBUTTONDBLCLK = 0xA3;
        const int HTCLIENT = 1;

        if (m.Msg == WM_GETMINMAXINFO)
        {
            base.WndProc(ref m);
            try
            {
                MINMAXINFO info = Marshal.PtrToStructure<MINMAXINFO>(m.LParam);
                Screen screen = Screen.FromControl(this) ?? Screen.PrimaryScreen!;
                Rectangle work = screen.WorkingArea;
                Rectangle screenBounds = screen.Bounds;
                info.ptMaxPosition = new Point(
                    Math.Max(0, work.Left - screenBounds.Left),
                    Math.Max(0, work.Top - screenBounds.Top));
                info.ptMaxSize = new Point(work.Width, work.Height);
                Marshal.StructureToPtr(info, m.LParam, false);
            }
            catch { }
            return;
        }

        if (m.Msg == WM_NCLBUTTONDBLCLK)
        {
            m.Result = IntPtr.Zero;
            return;
        }

        if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal)
        {
            base.WndProc(ref m);
            if ((int)m.Result == HTCLIENT)
            {
                int hit = CurrentEdgeHit();
                if (hit != 0)
                {
                    m.Result = (IntPtr)hit;
                    return;
                }
            }
            return;
        }

        base.WndProc(ref m);
    }

    private int CurrentEdgeHit()
    {
        return HitTestClient(PointToClient(Cursor.Position), ClientSize);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        ApplyWindowTheme(_lightTheme);
    }

    private void ApplyWindowTheme(bool light)
    {
        _lightTheme = light;
        Color background = light ? Color.FromArgb(247, 243, 234) : Color.FromArgb(5, 6, 11);
        Color foreground = light ? Color.FromArgb(43, 36, 51) : Color.FromArgb(238, 240, 248);
        try
        {
            BackColor = background;
            ForeColor = foreground;
            Padding = IsMaximizedState ? new Padding(0) : new Padding(1);
            if (_webView != null) _webView.DefaultBackgroundColor = background;
            if (_titleBar != null) _titleBar.BackColor = background;
            foreach (Panel? grip in new[] { _leftResizeGrip, _rightResizeGrip, _bottomResizeGrip })
            {
                if (grip != null) grip.BackColor = background;
            }
            foreach (Button? button in new[] { _appMenuButton, _editMenuButton, _minimizeButton, _maximizeButton, _closeButton })
            {
                if (button == null) continue;
                button.ForeColor = foreground;
                button.FlatAppearance.MouseOverBackColor = Color.Transparent;
                button.FlatAppearance.MouseDownBackColor = Color.Transparent;
            }
            if (_sidebarButton != null) _sidebarButton.ForeColor = foreground;
            if (_closeButton != null)
            {
                _closeButton.FlatAppearance.MouseOverBackColor = Color.FromArgb(196, 43, 28);
                _closeButton.FlatAppearance.MouseDownBackColor = Color.FromArgb(150, 30, 20);
            }
            _sidebarButton?.Invalidate();
            if (_titleMenu != null)
            {
                _titleMenu.Close();
                _titleMenu = null;
            }
            _titleBar?.Invalidate();
        }
        catch (Exception ex)
        {
            try
            {
                string logs = Path.Combine(_appDir, "data", "logs");
                Directory.CreateDirectory(logs);
                File.AppendAllText(Path.Combine(logs, "host.log"),
                    $"[{DateTimeOffset.Now:O}] theme: {ex}{Environment.NewLine}", Encoding.UTF8);
            }
            catch { }
        }
        ApplyDwmTheme(light);
        ApplyWindowShape();
        try { Invalidate(); } catch { }
    }

    private void ApplyDwmTheme(bool light)
    {
        if (!IsHandleCreated) return;
        try
        {
            int dark = light ? 0 : 1;
            DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int)); // DWMWA_USE_IMMERSIVE_DARK_MODE
            DwmSetWindowAttribute(Handle, 19, ref dark, sizeof(int)); // DWMWA_USE_IMMERSIVE_DARK_MODE (older builds)

            int caption = light ? 0x00EAF3F7 : 0x00160D0B; // COLORREF
            DwmSetWindowAttribute(Handle, 35, ref caption, sizeof(int)); // DWMWA_CAPTION_COLOR
            int text = light ? 0x0033242B : 0x00F8F0EE; // COLORREF
            DwmSetWindowAttribute(Handle, 36, ref text, sizeof(int)); // DWMWA_TEXT_COLOR
            int border = IsMaximizedState
                ? unchecked((int)0xFFFFFFFE) // DWMWA_COLOR_NONE: no outer border when maximized
                : light ? 0x00C2D0D8 : 0x00232838; // COLORREF
            DwmSetWindowAttribute(Handle, 34, ref border, sizeof(int)); // DWMWA_BORDER_COLOR
            int corners = IsMaximizedState ? 1 : 2; // DONOTROUND / ROUND
            DwmSetWindowAttribute(Handle, 33, ref corners, sizeof(int)); // DWMWA_WINDOW_CORNER_PREFERENCE

            SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0,
                0x0001 | 0x0002 | 0x0004 | 0x0010 | 0x0020); // NOSIZE|NOMOVE|NOZORDER|NOACTIVATE|FRAMECHANGED
        }
        catch { }
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);

    private async Task StartAsync()
    {
        try
        {
            Task<int> serverTask = EnsureServerAsync();
            await InitWebViewAsync();
            _port = await serverTask;
            _webView?.CoreWebView2?.Navigate($"http://127.0.0.1:{_port}/");
        }
        catch (Exception ex)
        {
            Log(ex.ToString());
            string message = BuildErrorHtml(ex.Message);
            if (_webView?.CoreWebView2 != null)
            {
                _webView.CoreWebView2.NavigateToString(message);
                _webView.Visible = true;
            }
            else
            {
                MessageBox.Show(this, ex.Message + "\n\n日志：data\\logs\\host.log", "星见启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }
    }

    private async Task InitWebViewAsync()
    {
        Directory.CreateDirectory(Path.Combine(_appDir, "data"));
        Directory.CreateDirectory(Path.Combine(_appDir, "data", "logs"));

        _webView = new WebView2
        {
            Dock = DockStyle.None,
            Location = new Point(0, _titleBar?.Height ?? 60),
            Size = new Size(ClientSize.Width, Math.Max(0, ClientSize.Height - (_titleBar?.Height ?? 60))),
            Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right,
            DefaultBackgroundColor = Color.FromArgb(5, 6, 11),
            Visible = true
        };
        Controls.Add(_webView);
        _titleBar?.BringToFront();
        CreateResizeGrips();

        CoreWebView2Environment environment = await CoreWebView2Environment.CreateAsync(
            null,
            Path.Combine(_appDir, "data", "webview-profile"),
            null);
        await _webView.EnsureCoreWebView2Async(environment);

        CoreWebView2 core = _webView.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.WindowCloseRequested += (_, _) => BeginInvoke(new Action(Close));
        core.WebMessageReceived += (_, e) =>
        {
            try
            {
                using JsonDocument doc = JsonDocument.Parse(e.WebMessageAsJson);
                JsonElement root = doc.RootElement;
                if (!root.TryGetProperty("type", out JsonElement type) || type.GetString() != "hoshimi-window")
                    return;
                string action = root.TryGetProperty("action", out JsonElement act) ? (act.GetString() ?? "") : "";
                string theme = root.TryGetProperty("theme", out JsonElement themeEl) ? (themeEl.GetString() ?? "") : "";
                BeginInvoke(new Action(() =>
                {
                    if (action == "close") Close();
                    else if (action == "minimize") WindowState = FormWindowState.Minimized;
                    else if (action == "theme") ApplyWindowTheme(theme == "light");
                }));
            }
            catch { }
        };
        core.NavigationCompleted += (_, args) =>
        {
            if (!args.IsSuccess)
            {
                string url = core.Source ?? "";
                if (url.Contains("127.0.0.1", StringComparison.Ordinal))
                {
                    Log($"Navigation failed: {args.WebErrorStatus} {url}");
                }
            }
        };

        core.NavigateToString(LoadingHtml);
    }

    private async Task<int> EnsureServerAsync()
    {
        int existing = await TryGetRunningPortAsync();
        if (existing > 0)
        {
            _ownsServer = false;
            return existing;
        }

        string? node = FindNode();
        if (node == null)
        {
            throw new FileNotFoundException("没有找到 Node.js 运行时。请确认 runtime\\node.exe 存在，或系统 PATH 中有 node.exe。");
        }

        var psi = new ProcessStartInfo
        {
            FileName = node,
            Arguments = $"\"{Path.Combine(_appDir, "server.js")}\" --no-open --no-reuse",
            WorkingDirectory = _appDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        };
        _server = Process.Start(psi) ?? throw new InvalidOperationException("无法启动本地服务进程。");
        _ownsServer = true;

        for (int i = 0; i < 80; i++)
        {
            await Task.Delay(350);
            if (_server.HasExited)
            {
                throw new InvalidOperationException($"本地服务提前退出（exit code {_server.ExitCode}）。请查看 data\\logs\\app.log。");
            }
            int port = await TryGetRunningPortAsync();
            if (port > 0) return port;
        }

        throw new TimeoutException("本地服务启动超时。请查看 data\\logs\\app.log。");
    }

    private async Task<int> TryGetRunningPortAsync()
    {
        try
        {
            string runtimeFile = Path.Combine(_appDir, "data", "runtime.json");
            if (!File.Exists(runtimeFile)) return 0;
            string json = await File.ReadAllTextAsync(runtimeFile, Encoding.UTF8);
            using JsonDocument document = JsonDocument.Parse(json);
            if (!document.RootElement.TryGetProperty("port", out JsonElement portElement)) return 0;
            if (!portElement.TryGetInt32(out int port) || port <= 0) return 0;

            string ping = await Http.GetStringAsync($"http://127.0.0.1:{port}/api/ping");
            using JsonDocument pingDoc = JsonDocument.Parse(ping);
            if (pingDoc.RootElement.TryGetProperty("app", out JsonElement app) &&
                string.Equals(app.GetString(), "星见", StringComparison.Ordinal))
            {
                return port;
            }
        }
        catch { }
        return 0;
    }

    private string? FindNode()
    {
        string bundled = Path.Combine(_appDir, "runtime", "node.exe");
        if (File.Exists(bundled)) return bundled;
        string local = Path.Combine(_appDir, "node.exe");
        if (File.Exists(local)) return local;

        string? path = Environment.GetEnvironmentVariable("PATH");
        if (!string.IsNullOrWhiteSpace(path))
        {
            foreach (string raw in path.Split(';'))
            {
                try
                {
                    string dir = raw.Trim().Trim('"');
                    if (dir.Length == 0) continue;
                    string candidate = Path.Combine(dir, "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }
        }
        return null;
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        try
        {
            if (_webView != null)
            {
                _webView.Dispose();
                _webView = null;
            }
        }
        catch { }

        if (_ownsServer && _server != null)
        {
            try
            {
                if (!_server.HasExited) _server.Kill(entireProcessTree: true);
            }
            catch
            {
                try { _server.Kill(); } catch { }
            }
            try
            {
                string runtime = Path.Combine(_appDir, "data", "runtime.json");
                if (File.Exists(runtime)) File.Delete(runtime);
            }
            catch { }
        }

        base.OnFormClosing(e);
    }

    private void Log(string message)
    {
        try
        {
            string dir = Path.Combine(_appDir, "data", "logs");
            Directory.CreateDirectory(dir);
            File.AppendAllText(Path.Combine(dir, "host.log"), $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {message}{Environment.NewLine}", Encoding.UTF8);
        }
        catch { }
    }

    private sealed class RoundedButton : Button
    {
        public RoundedButton()
        {
            SetStyle(ControlStyles.Selectable, false);
            TabStop = false;
        }

        [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
        public int CornerRadius { get; set; } = 8;

        protected override bool ShowFocusCues => false;
        protected override bool ShowKeyboardCues => false;

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            ApplyRoundedRegion();
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            ApplyRoundedRegion();
        }

        private void ApplyRoundedRegion()
        {
            if (Width <= 0 || Height <= 0) return;
            try
            {
                using GraphicsPath path = BuildRoundedPath(
                    new RectangleF(0, 0, Width, Height),
                    Math.Min(CornerRadius, Height / 2F));
                Region next = new Region(path);
                Region? previous = Region;
                Region = next;
                previous?.Dispose();
            }
            catch { }
        }

        private static GraphicsPath BuildRoundedPath(RectangleF bounds, float radius)
        {
            GraphicsPath path = new GraphicsPath();
            float diameter = Math.Max(1F, radius * 2F);
            path.AddArc(bounds.Left, bounds.Top, diameter, diameter, 180, 90);
            path.AddArc(bounds.Right - diameter, bounds.Top, diameter, diameter, 270, 90);
            path.AddArc(bounds.Right - diameter, bounds.Bottom - diameter, diameter, diameter, 0, 90);
            path.AddArc(bounds.Left, bounds.Bottom - diameter, diameter, diameter, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    private sealed class MenuEntry
    {
        public string Text { get; }
        public string Shortcut { get; }
        public Action? Action { get; }
        public bool IsSeparator { get; }

        public MenuEntry(string text, string shortcut, Action? action, bool isSeparator = false)
        {
            Text = text;
            Shortcut = shortcut;
            Action = action;
            IsSeparator = isSeparator;
        }

        public static MenuEntry Separator => new MenuEntry("", "", null, true);
    }

    private sealed class PopupMenuForm : Form
    {
        private readonly Color _background;
        private readonly Color _foreground;
        private readonly Color _muted;
        private readonly Color _hover;
        private readonly Color _border;
        private readonly System.Windows.Forms.Timer _motionTimer;
        private readonly Stopwatch _motionClock = new();
        private Point _restingLocation;
        private bool _closing;
        private bool _allowClose;

        public PopupMenuForm(IReadOnlyList<MenuEntry> entries, bool light)
        {
            _background = light ? Color.FromArgb(250, 247, 240) : Color.FromArgb(16, 18, 30);
            _foreground = light ? Color.FromArgb(43, 36, 51) : Color.FromArgb(232, 236, 246);
            _muted = light ? Color.FromArgb(116, 106, 124) : Color.FromArgb(143, 150, 170);
            _hover = light ? Color.FromArgb(232, 226, 240) : Color.FromArgb(33, 37, 54);
            _border = light ? Color.FromArgb(225, 217, 207) : Color.FromArgb(38, 43, 63);

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            TopMost = true;
            AutoScaleMode = AutoScaleMode.None;
            KeyPreview = true;
            Padding = new Padding(1);
            BackColor = _background;
            ForeColor = _foreground;
            Font = new Font("Microsoft YaHei UI", 10F, FontStyle.Regular);
            Opacity = 0;
            _motionTimer = new System.Windows.Forms.Timer { Interval = 16 };
            _motionTimer.Tick += (_, _) => AnimateMotion();

            const int width = 220;
            const int itemHeight = 32;
            const int separatorHeight = 9;
            const int pad = 6;
            int height = pad * 2 + entries.Sum(entry => entry.IsSeparator ? separatorHeight : itemHeight);
            ClientSize = new Size(width, height);

            int y = pad;
            foreach (MenuEntry entry in entries)
            {
                if (entry.IsSeparator)
                {
                    Panel separator = new Panel
                    {
                        Location = new Point(10, y + separatorHeight / 2),
                        Size = new Size(width - 20, 1),
                        BackColor = _border
                    };
                    Controls.Add(separator);
                    y += separatorHeight;
                    continue;
                }

                Panel row = new Panel
                {
                    Location = new Point(pad, y),
                    Size = new Size(width - pad * 2, itemHeight),
                    BackColor = Color.Transparent,
                    Cursor = Cursors.Hand
                };
                Label label = new Label
                {
                    Text = entry.Text,
                    Dock = DockStyle.Fill,
                    Padding = new Padding(10, 0, 64, 0),
                    TextAlign = ContentAlignment.MiddleLeft,
                    ForeColor = _foreground,
                    BackColor = Color.Transparent,
                    Cursor = Cursors.Hand
                };
                Label shortcut = new Label
                {
                    Text = entry.Shortcut,
                    Dock = DockStyle.Right,
                    Width = 62,
                    TextAlign = ContentAlignment.MiddleRight,
                    ForeColor = _muted,
                    BackColor = Color.Transparent,
                    Cursor = Cursors.Hand
                };
                row.Controls.Add(label);
                row.Controls.Add(shortcut);

                void Enter(object? _, EventArgs __) => row.BackColor = _hover;
                void Leave(object? _, EventArgs __)
                {
                    if (!row.ClientRectangle.Contains(row.PointToClient(Cursor.Position)))
                        row.BackColor = Color.Transparent;
                }
                row.MouseEnter += Enter;
                label.MouseEnter += Enter;
                shortcut.MouseEnter += Enter;
                row.MouseLeave += Leave;
                label.MouseLeave += Leave;
                shortcut.MouseLeave += Leave;

                void Invoke(object? _, EventArgs __)
                {
                    Close();
                    entry.Action?.Invoke();
                }
                row.Click += Invoke;
                label.Click += Invoke;
                shortcut.Click += Invoke;

                Controls.Add(row);
                y += itemHeight;
            }

            KeyDown += (_, e) =>
            {
                if (e.KeyCode == Keys.Escape) Close();
            };
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using Pen pen = new Pen(_border, 1F);
            e.Graphics.DrawRectangle(pen, 0, 0, Width - 1, Height - 1);
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            ApplyRoundedRegion();
            _restingLocation = Location;
            Location = new Point(_restingLocation.X, _restingLocation.Y - 5);
            Opacity = 0;
            _closing = false;
            _motionClock.Restart();
            _motionTimer.Start();
            BeginInvoke(new Action(() =>
            {
                Deactivate += (_, _) => Close();
            }));
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!_allowClose)
            {
                e.Cancel = true;
                if (!_closing)
                {
                    _closing = true;
                    _motionClock.Restart();
                    _motionTimer.Start();
                }
                return;
            }
            base.OnFormClosing(e);
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            _motionTimer.Stop();
            _motionTimer.Dispose();
            base.OnFormClosed(e);
        }

        private void AnimateMotion()
        {
            double duration = _closing ? 90d : 130d;
            double progress = Math.Min(1d, _motionClock.Elapsed.TotalMilliseconds / duration);
            double eased = 1d - Math.Pow(1d - progress, 3d);
            if (_closing)
            {
                Opacity = Math.Max(0d, 1d - eased);
                Location = new Point(_restingLocation.X, _restingLocation.Y - (int)Math.Round(3d * eased));
                if (progress >= 1d)
                {
                    _motionTimer.Stop();
                    _allowClose = true;
                    Close();
                }
            }
            else
            {
                Opacity = eased;
                Location = new Point(_restingLocation.X, _restingLocation.Y - (int)Math.Round(5d * (1d - eased)));
                if (progress >= 1d)
                {
                    _motionTimer.Stop();
                    Opacity = 1d;
                    Location = _restingLocation;
                }
            }
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            ApplyRoundedRegion();
        }

        private void ApplyRoundedRegion()
        {
            if (Width <= 0 || Height <= 0) return;
            using GraphicsPath path = new GraphicsPath();
            float radius = 10F;
            float diameter = radius * 2F;
            path.AddArc(0, 0, diameter, diameter, 180, 90);
            path.AddArc(Width - diameter, 0, diameter, diameter, 270, 90);
            path.AddArc(Width - diameter, Height - diameter, diameter, diameter, 0, 90);
            path.AddArc(0, Height - diameter, diameter, diameter, 90, 90);
            path.CloseFigure();
            Region = new Region(path);
        }
    }

    private const string LoadingHtml = """
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  html, body { height: 100%; margin: 0; background: #05060b; overflow: hidden; }
  body { display: grid; place-items: center; font-family: "Microsoft YaHei UI", "Segoe UI", sans-serif; color: #eef0f8; }
  .wrap { display: flex; flex-direction: column; align-items: center; gap: 16px; }
  .mark { width: 72px; height: 72px; display: grid; place-items: center; border-radius: 24px; background: rgba(196,181,253,.07); border: 1px solid rgba(196,181,253,.2); box-shadow: 0 0 60px -12px rgba(196,181,253,.65); }
  svg { width: 48px; height: 48px; filter: drop-shadow(0 0 18px rgba(196,181,253,.55)); animation: breathe 2.6s ease-in-out infinite; }
  @keyframes breathe { 50% { transform: scale(1.06); } }
  .name { font-family: Bahnschrift, "Segoe UI", sans-serif; font-size: 24px; letter-spacing: .34em; padding-left: .34em; }
  .sub { color: #737a93; font-size: 10px; letter-spacing: .22em; }
  .bar { width: 160px; height: 2px; background: rgba(255,255,255,.08); border-radius: 99px; overflow: hidden; margin-top: 6px; }
  .bar i { display: block; width: 38%; height: 100%; border-radius: inherit; background: linear-gradient(110deg,#c4b5fd,#f0abfc,#67e8f9); animation: slide 1.4s ease-in-out infinite; }
  @keyframes slide { 0% { transform: translateX(-120%); } 100% { transform: translateX(330%); } }
</style>
</head>
<body>
  <div class="wrap">
    <div class="mark">
      <svg viewBox="0 0 48 48"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset=".5" stop-color="#f0abfc"/><stop offset="1" stop-color="#67e8f9"/></linearGradient></defs><path d="M24 4c1.8 11.2 8.8 18.2 20 20-11.2 1.8-18.2 8.8-20 20-1.8-11.2-8.8-18.2-20-20C15.2 22.2 22.2 15.2 24 4Z" fill="url(#g)"/><circle cx="36.5" cy="11.5" r="2.2" fill="#f0abfc" opacity=".9"/></svg>
    </div>
    <div class="name">星见</div>
    <div class="sub">HOSHIMI · GALGAME LIBRARY</div>
    <div class="bar"><i></i></div>
  </div>
</body>
</html>
""";

    private static string BuildErrorHtml(string message)
    {
        string safe = System.Net.WebUtility.HtmlEncode(message);
        return $$"""
<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><style>
html,body{height:100%;margin:0;background:#05060b;overflow:hidden;font-family:"Microsoft YaHei UI","Segoe UI",sans-serif;color:#eef0f8}
body{display:grid;place-items:center}
.box{max-width:600px;padding:36px 40px;border:1px solid rgba(251,113,133,.25);border-radius:22px;background:rgba(255,255,255,.03);text-align:center}
h1{margin:0 0 10px;font-size:20px;color:#fda4af}p{margin:0;color:#a3a9bf;font-size:13px;line-height:1.8;white-space:pre-wrap}
small{display:block;margin-top:16px;color:#737a93;font-size:10px}
</style></head>
<body><div class="box"><h1>星见启动失败</h1><p>{{safe}}</p><small>请查看 data\logs\app.log 与 data\logs\host.log</small></div></body>
</html>
""";
    }
}
