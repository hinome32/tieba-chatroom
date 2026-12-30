from pathlib import Path
import sys
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

router = APIRouter(tags=["UI Pages"])


def get_ui_dir() -> Path:
    base_dir = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    return base_dir / "ui"


@router.get("/", include_in_schema=False)
async def index_page():
    index_path = get_ui_dir() / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail=f"未找到页面文件: {index_path}")
    return FileResponse(index_path, media_type="text/html; charset=utf-8")

