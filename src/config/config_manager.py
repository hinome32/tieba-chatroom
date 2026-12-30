import json
import os
import sys
from pathlib import Path
from typing import Any

from src.cypher.cypher_utils import encode_bduss, decode_bduss
from src.schemas.schemas import UIConfig

APP_NAME = "TiebaChatConsole"
UI_CONFIG_FILE_NAME = "ui_config.json"


def get_exe_dir() -> Path:
    """
    获取打包后 exe 所在目录；开发环境下回退到当前文件所在目录。
    """
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def get_appdata_dir() -> Path:
    """
    获取 APPDATA 配置目录（不强制预先创建，避免无意义目录）。
    """
    appdata = os.getenv("APPDATA") or str(Path.home() / "AppData" / "Roaming")
    return Path(appdata) / APP_NAME


def get_candidate_config_paths(file_name: str) -> list[Path]:
    """
    返回候选配置文件路径列表：优先 exe 所在目录，其次 APPDATA。
    """
    exe_dir_path = get_exe_dir() / file_name
    appdata_path = get_appdata_dir() / file_name
    if exe_dir_path == appdata_path:
        return [exe_dir_path]
    return [exe_dir_path, appdata_path]


def _read_json_file(path: Path) -> dict[str, Any] | None:
    """
    安全读取并解析 JSON 文件，失败或不存在返回 None。
    """
    if not path.exists() or not path.is_file():
        return None
    # noinspection PyBroadException
    try:
        raw = path.read_text(encoding="utf-8")
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _parse_ui_config(data: dict[str, Any] | None) -> UIConfig | None:
    if not data:
        return None
    if "theme_list" not in data or not data["theme_list"]:
        return None
    if "bduss_list" not in data or data["bduss_list"] is None:
        return None
    # noinspection PyBroadException
    try:
        return UIConfig(
            theme_list=data["theme_list"],
            bduss_list=data["bduss_list"],
        )
    except Exception:
        return None


def _resolve_target_write_path(file_name: str) -> list[Path]:
    """
    确定写入目标顺序：
    1. 若 exe 目录已有有效配置，则只写 exe 目录；
    2. 若仅 APPDATA 已有有效配置，则优先写 APPDATA（失败回退 exe 目录）；
    3. 若两边都没有有效配置，则优先写 APPDATA（失败回退 exe 目录）。
    """
    exe_path = get_exe_dir() / file_name
    appdata_path = get_appdata_dir() / file_name

    if exe_path == appdata_path:
        return [exe_path]

    if _parse_ui_config(_read_json_file(exe_path)) is not None:
        return [exe_path]

    return [appdata_path, exe_path]


def _write_json_to_target(file_name: str, content: str) -> Path:
    last_error: Exception | None = None
    for target_path in _resolve_target_write_path(file_name):
        try:
            target_path.parent.mkdir(parents=True, exist_ok=True)
            target_path.write_text(content, encoding="utf-8")
            return target_path
        except Exception as exc:
            last_error = exc
            continue
    if last_error is not None:
        raise last_error
    raise OSError(f"无法写入配置文件: {file_name}")


def load_ui_config() -> UIConfig | None:
    """
    读取 ui_config.json：
    - exe 目录有有效配置时优先读取 exe 目录；
    - 否则读取 APPDATA。
    """
    for path in get_candidate_config_paths(UI_CONFIG_FILE_NAME):
        data = _read_json_file(path)
        if data and isinstance(data.get("bduss_list"), list):
            decoded_items = []
            for item in data["bduss_list"]:
                if isinstance(item, dict):
                    copied = dict(item)
                    if "bduss" in copied:
                        copied["bduss"] = decode_bduss(copied["bduss"])
                    decoded_items.append(copied)
                else:
                    decoded_items.append(item)
            data = {**data, "bduss_list": decoded_items}
        parsed = _parse_ui_config(data)
        if parsed is not None:
            return parsed
    return None


def save_ui_config(ui_config: UIConfig) -> UIConfig:
    """
    保存 ui_config.json：
    - exe 目录有有效配置时写 exe 目录；
    - 否则优先写 APPDATA，失败回退 exe 目录。
    """
    payload = ui_config.model_dump()
    for item in payload.get("bduss_list") or []:
        if "bduss" in item:
            item["bduss"] = encode_bduss(item["bduss"])

    _write_json_to_target(
        UI_CONFIG_FILE_NAME,
        json.dumps(payload, ensure_ascii=False, indent=2),
    )
    return ui_config


def load_activated_bduss(ui_config: UIConfig = None) -> str | None:
    if not ui_config:
        ui_config = load_ui_config()

    if not ui_config:
        return None

    bduss_list = ui_config.bduss_list
    activated_item = next(
        (item for item in bduss_list if item.get("active") is True),
        None,
    )
    if activated_item:
        return activated_item["bduss"]
    return None


def build_default_ui_config() -> UIConfig:
    return UIConfig(
        theme_list=[
            {"name": "浅色模式", "type": 0, "active": True},
            {"name": "深色模式", "type": 1, "active": False},
        ],
        bduss_list=[],
    )


def delete_config_bduss(bduss: str) -> None:
    clean_bduss = (bduss or "").strip()
    if not clean_bduss:
        return

    ui_config = load_ui_config()
    if not ui_config:
        return None

    bduss_list = ui_config.bduss_list
    if not bduss_list:
        return None

    remaining = [item for item in bduss_list if item["bduss"] != clean_bduss]
    if len(bduss_list) != len(remaining):
        ui_config.bduss_list = remaining
        save_ui_config(ui_config)


def active_config_bduss(bduss: str) -> None:
    clean_bduss = (bduss or "").strip()
    if not clean_bduss:
        return None

    ui_config = load_ui_config()
    if not ui_config or not ui_config.bduss_list:
        return None

    matched = False
    for item in ui_config.bduss_list:
        if not matched and item["bduss"] == clean_bduss:
            item["active"] = True
            matched = True
        else:
            item["active"] = False

    if not matched:
        return None

    save_ui_config(ui_config)
