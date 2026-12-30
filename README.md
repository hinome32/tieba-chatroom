<div align="center">

<img height="300" width="300" src="./docs/img/logo.png" alt="Logo"/>

# 贴吧聊天室桌面客户端

**基于 aiotieba、FastAPI 和 pywebview 的贴吧聊天室桌面客户端**

</div>

---

## 核心特性

|     特性     |                      说明                      |
|:----------:|:--------------------------------------------:|
| BDUSS 账户切换 |               通过 BDUSS 允许多账户切换               |
|    贴吧搜索    |                  通过关键字搜索贴吧                   |
|   已关注贴吧    | 显示当前账户所关注的贴吧信息,例如：关注人数、热度、是否签到、贴吧头衔等级、今日发贴数等 |
|   贴吧聊天频道   |        发送聊天文字和图片等消息，撤回消息，查看图片，翻查历史消息         |
|    主题切换    |                 可切换深浅两种模式的主题                 |

## 界面概览

<div align="center">

<img src="./docs/img/1.png" alt="主界面">

</div>

## 运行环境和配置存储

> 本项目目前暂只支持在`Windows10`和`Windows11`上运行，
> 因`pywebview`在win10和win11上调用了`webview2`进行UI展示，
> 一些老版本的win10可能无法运行， 需要先去微软官方 [下载](https://developer.microsoft.com/zh-cn/microsoft-edge/webview2)
> 并安装`Microsoft Edge WebView2 Runtime`。

> 本项目运行时会产生配置文件：`ui_config.json`，该配置文件用于保存主题模式和多账号信息
> 如果是首次运行，则配置文件存放于`C:\Users\{当前账户}\AppData\Roaming\TiebaChatConsole`目录中，
> 如果将`ui_config.json`存放于运行文件exe同目录下，则优先读写该位置的配置。

## 本地开发和打包

### 克隆代码

> `git clone https://github.com/hinome32/tieba-chatroom.git`

### 构建开发环境

> 从Python官网 [下载](https://www.python.org/downloads/windows/)
> 并安装开发运行环境，python操作系统版本要选择`Windows installer (64-bit)`，
> 版本号可选择`3.15.0+`、`3.14.0+`、`3.13.0+`。

> 用PowerShell进入项目根目录，执行以下语句:

```shell
# 虚拟环境初始化
python.exe -m venv .venv

# 激活虚拟环境
.\.venv\Scripts\Activate.ps1

# 安装依赖，含打包工具pyinstaller
pip install -r requirements-build.txt

# 本地项目运行
python -m src.main

# 打包，exe文件将在dist目录中生成
pyinstaller --clean TiebaChatConsole.spec

# 运行
.\dist\TiebaChatConsole.exe

```

## 项目结构

```text
tieba-chatroom   
└───src
    ├───cache                       # 客户端缓存
    ├───config                      # 配置文件读写
    ├───enhance                     # 客户端增强
    │   ├───get_chatroom_msgs       # 获取聊天室消息
    │   ├───search_forums           # 搜索贴吧
    │   ├───send_chatroom_msg       # 发送聊天室消息
    │   ├───upload_chatroom_image   # 上传聊天室图片
    │   └───ztbox                   # 模拟移动端操作日志上传，主要是为了规避风控，目前尚未启用
    ├───patches                     # 补丁
    ├───schemas                     # 数据结构定义
    └───ui                          # 前端UI
        ├───css
        ├───img
        └───js
```

## 核心开源组件

| 项目                                               | 说明                                                                                     |
|--------------------------------------------------|----------------------------------------------------------------------------------------|
| [aiotieba](https://github.com/lumina37/aiotieba) | 贴吧接口合集✨可用于工具箱/吧务管理/数据采集                                                                |             
| [fastapi](https://github.com/fastapi/fastapi)    | FastAPI framework, high performance, easy to learn, fast to code, ready for production |
| [uvicorn](https://github.com/Kludex/uvicorn)     | An ASGI web server, for Python. 🦄                                                     |
| [pywebview](https://github.com/r0x0r/pywebview)  | Build GUI for your Python program with JavaScript, HTML, and CSS                       | 

## 项目说明

### 隐私和安全

> `BDUSS`是贴吧账号的重要令牌，不慎泄露，将让他人有机会操作您的贴吧账号，需谨慎保存。

> 本项目在您本地运行，除了因功能需要而对接百度贴吧接口外，
> 不会向任何第三方接口发送消息，即使是图床，也是移动端所使用的官方图床接口。

> 本项目的配置文件除`BDUSS`外采用明文存储，如果在多人陌生环境下使用，当不再使用时，请注意在UI中移除账号配置或者直接删除配置文件。

### 支持和应援

> 本项目暂不支持`Issues`和`Pull requests`，如需讨论和建议，请前往百度贴吧
[火考子吧](https://tieba.baidu.com/f?kw=%E7%81%AB%E8%80%83%E5%AD%90&fr=frs) 发贴。

> 本项目是为了应援一时兴起，如果本项目对您有帮助，
> 请关注并支持B站主播 [火羽ひのめ](https://space.bilibili.com/2094031249?spm_id_from=333.337.0.0)

