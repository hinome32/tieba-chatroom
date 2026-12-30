import socket
import threading
import time

import uvicorn
import webview
from fastapi.staticfiles import StaticFiles

from src.ui_api import app
from src.ui_page import get_ui_dir
from src.ui_page import router as ui_page_router


def _setup_app() -> None:
    ui_dir = get_ui_dir()
    css_dir = ui_dir / "css"
    img_dir = ui_dir / "img"
    js_dir = ui_dir / "js"

    app.include_router(ui_page_router)
    app.mount("/css", StaticFiles(directory=css_dir), name="ui-css")
    app.mount("/img", StaticFiles(directory=img_dir), name="ui-img")
    app.mount("/js", StaticFiles(directory=js_dir), name="ui-js")


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def is_port_available(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def choose_port(preferred: int = 8000) -> int:
    if is_port_available(preferred):
        return preferred
    return find_free_port()


def _wait_for_server_ready(server: uvicorn.Server, port: int, timeout: float = 5.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if getattr(server, "started", False):
            return
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                return
        time.sleep(0.05)


def main() -> None:
    _setup_app()

    port = choose_port(8000)
    url = f"http://127.0.0.1:{port}/?mode=webview"

    config = uvicorn.Config(
        app,
        host="127.0.0.1",
        port=port,
        log_level="warning",
        reload=False,  # 打包后必须关闭 reload
    )
    server = uvicorn.Server(config)

    server_thread = threading.Thread(target=server.run, name="uvicorn-server", daemon=True)
    server_thread.start()

    _wait_for_server_ready(server, port)

    def on_closing() -> None:
        server.should_exit = True

    window = webview.create_window("贴吧聊天控制台", url, width=1500, height=850)
    window.events.closing += on_closing

    try:
        webview.start()
    finally:
        server.should_exit = True
        server_thread.join(timeout=5.0)


if __name__ == "__main__":
    main()
