# 打包说明

## 生成便携目录

```powershell
cd D:\Game\galgame\hoshimi-next
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\package.ps1
```

输出：

```text
dist/Hoshimi/                 可直接运行的便携目录
dist/Hoshimi-portable.zip     可分发的压缩包
```

## 包含内容

```text
Hoshimi.exe        WebView2 宿主
runtime/           随包 Node.js
public/            旧版前端，原样保留
src/               分层后的服务端模块
server.js          组装与启动入口
tools/             aria2 / 7-Zip
package.json
启动/停止脚本
```

不包含：

```text
data/              首次启动时由宿主创建
tests/             开发期测试
host/              C# 源码与构建产物
docs/              设计文档与截图
```

## 启动

双击 `Hoshimi.exe`，或调试时：

```powershell
runtime\node.exe server.js --no-open --port=47819
```

指定端口：

```powershell
runtime\node.exe server.js --no-open --port=47819
```

## 验证

```powershell
# 1. 构建
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\package.ps1

# 2. 直接启动随包 Node
$pkg = "D:\Game\galgame\hoshimi-next\dist\Hoshimi"
$p = Start-Process (Join-Path $pkg "runtime\node.exe") `
  -ArgumentList @("server.js", "--no-open", "--port=47819") `
  -WorkingDirectory $pkg -PassThru

# 3. 健康检查
Invoke-RestMethod http://127.0.0.1:47819/api/ping

# 4. 清理测试数据
Stop-Process -Id $p.Id -Force
Remove-Item (Join-Path $pkg "data") -Recurse -Force
```

## 注意

- `Hoshimi.exe` 使用全局互斥锁，同一时间只允许一个实例。
- 测试新版 EXE 前，需要先退出正在运行的旧版星见；否则新进程会激活旧窗口后退出。
- 打包脚本只写入 `dist/`，不会修改旧项目 `D:\Game\galgame\Hoshimi` 或其 `data/`。
