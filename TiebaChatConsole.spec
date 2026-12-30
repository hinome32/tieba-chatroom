import sys
from pathlib import Path

# .spec 在 tieba-chatroom 根目录时，SPECPATH 即为项目根目录
PROJECT_ROOT = Path(SPECPATH).resolve()
SRC_DIR = PROJECT_ROOT / "src"

# 动态查找 python3t.dll（优先 abi3t-compat 子目录，其次解释器根目录）
extra_binaries = []
for candidate in (
    Path(sys.base_prefix) / "abi3t-compat" / "python3t.dll",
    Path(sys.base_prefix) / "python3t.dll",
):
    if candidate.is_file():
        extra_binaries.append((str(candidate), "."))
        break

a = Analysis(
    [str(SRC_DIR / "main.py")],
    pathex=[str(PROJECT_ROOT)],
    binaries=extra_binaries,
    datas=[
        (str(SRC_DIR / "ui"), "ui"),
    ],
    hiddenimports=[
        "src.ui_api",
        "src.ui_page",
        "src.main",
        "src.config.config_manager",
        "src.cache.client_cache",
        "src.enhance.client",
        "src.enhance.get_chatroom_msgs",
        "src.enhance.get_chatroom_msgs._api",
        "src.enhance.search_forums",
        "src.enhance.search_forums._api",
        "src.enhance.search_forums._classdef",
        "src.enhance.send_chatroom_msg",
        "src.enhance.send_chatroom_msg._api",
        "src.enhance.upload_chatroom_image",
        "src.enhance.upload_chatroom_image._api",
        "src.enhance.ztbox",
        "src.enhance.ztbox._api",
        "src.patches.get_roomlist_by_fid_patches",
        "src.patches.get_self_follow_forums_patches",
        "src.schemas.schemas",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="TiebaChatConsole",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(SRC_DIR / "ui/img/favicon.ico"),
)