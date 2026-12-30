import time
from sys import maxsize as LONG_MAX

import aiotieba.helper.crypto as blcp
import os
from aiotieba.enums import ReqUInfo
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.sessions import SessionMiddleware
from typing import Any

import src.patches.get_roomlist_by_fid_patches as get_roomlist_by_fid_patches
import src.patches.get_self_follow_forums_patches as get_self_follow_forums_patches
from src.cache.client_cache import client_cache
from src.config.config_manager import (
    load_ui_config,
    save_ui_config,
    load_activated_bduss,
    delete_config_bduss,
    build_default_ui_config,
)
from src.schemas.schemas import (
    ApiResponse,
    BasicUserInfo,
    ChatroomDetail,
    ChatroomList,
    ChatroomMsgItem,
    ForumCard,
    ForumItem,
    ChatroomBlockItem,
    SendChatroomMsgBody,
    WithdrawChatroomMsgBody,
    BdussBody,
    ImageInfo,
    UploadChatroomImageBody,
    UploadChatroomImageResult,
    UIConfig
)

get_self_follow_forums_patches.apply_patches()
get_roomlist_by_fid_patches.apply_patches()


def success(data: Any = None, message: str = "ok", code: int = 200):
    return {
        "code": code,
        "message": message,
        "data": data,
        "ts": int(time.time())
    }


def failed(message: str = "failed", code: int = -1):
    return {
        "code": code,
        "message": message,
        "data": {},
        "ts": int(time.time())
    }


async def verify_bduss_and_build_info(bduss: str) -> tuple[bool, Any]:
    client = await client_cache.get(bduss)
    results = await client.get_self_info(ReqUInfo.ALL)
    if not results or getattr(results, "user_id", 0) == 0:
        return False, None
    baidu_uk = blcp.user_id2bduk(results.user_id)
    results.__setattr__("baidu_uk", baidu_uk)
    return True, results


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        yield
    finally:
        await client_cache.close_all()


app = FastAPI(lifespan=lifespan)

# 生产环境请通过环境变量 SESSION_SECRET_KEY 指定固定随机串，避免服务重启导致所有 Session 失效
SESSION_SECRET_KEY = os.getenv("SESSION_SECRET_KEY", "change-this-to-a-strong-random-secret")

app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET_KEY,
    session_cookie="tieba_console_session",
    max_age=7 * 24 * 3600,  # 7 天
    same_site="lax",
    https_only=False,  # 若走 HTTPS，建议设为 True
)


def _clear_session_auth(request: Request) -> None:
    request.session.pop("bduss", None)
    # 如果没有其他需要保留的 session 字段，也可以直接 request.session.clear()


def require_bduss(request: Request) -> str:
    activated_bduss = load_activated_bduss()
    if not activated_bduss:
        # 本地配置已无激活账号时，确保残留的 session 不会继续放行
        if request.session.get("bduss"):
            _clear_session_auth(request)
        raise PermissionError("当前未设置 BDUSS，请先输入并核对")

    session_bduss = request.session.get("bduss")
    if isinstance(session_bduss, str) and session_bduss.strip() == activated_bduss:
        return activated_bduss

    request.session["bduss"] = activated_bduss
    return activated_bduss


@app.exception_handler(PermissionError)
async def permission_error_handler(request: Request, exc: PermissionError):
    return JSONResponse(status_code=200, content=failed(str(exc), code=401))


@app.get("/api/auto_login", response_model=ApiResponse[BasicUserInfo])
async def auto_login(request: Request):
    activated_bduss = load_activated_bduss()
    if not activated_bduss:
        _clear_session_auth(request)
        return failed("未找到已保存的 BDUSS", code=401)

    ok, info = await verify_bduss_and_build_info(activated_bduss)
    if not ok:
        _clear_session_auth(request)
        delete_config_bduss(activated_bduss)
        return failed("已保存的 BDUSS 已失效，请重新输入", code=401)

    request.session["bduss"] = activated_bduss
    return success(info)


@app.post("/api/set_bduss", response_model=ApiResponse[BasicUserInfo])
async def set_bduss(body: BdussBody, request: Request):
    bduss = body.bduss.strip()
    if not bduss:
        return failed("BDUSS 不能为空")

    client = await client_cache.get(bduss)
    results = await client.get_self_info(ReqUInfo.ALL)

    if results.user_id == 0:
        # 从客户端缓存中移除
        await client_cache.remove_bduss(bduss)
        # 将 session 中的 bduss 移除
        _clear_session_auth(request)
        # 将失效的 bduss 配置项删除
        delete_config_bduss(bduss)
        return failed("BDUSS 无效")

    # 核对通过后写入 session 的 bduss 中
    request.session["bduss"] = bduss

    baidu_uk = blcp.user_id2bduk(results.user_id)
    results.__setattr__("baidu_uk", baidu_uk)
    return success(results)


@app.post("/api/remove_bduss")
async def remove_bduss(body: BdussBody, request: Request):
    bduss = body.bduss.strip()
    if not bduss:
        return failed("BDUSS 不能为空")
    session_bduss = request.session.get("bduss")
    if bduss == session_bduss:
        # 将 session 中的 bduss 移除
        _clear_session_auth(request)
    if isinstance(bduss, str):
        # 从客户端缓存中移除
        await client_cache.remove_bduss(bduss)
    # 将失效的 bduss 配置项删除
    delete_config_bduss(bduss)
    return success(True, message="已清除本地保存的 BDUSS")


@app.get("/api/get_self_info", response_model=ApiResponse[BasicUserInfo])
async def get_self_info(bduss: str = Depends(require_bduss)):
    ok, info = await verify_bduss_and_build_info(bduss)
    if not ok:
        return failed("BDUSS 无效或已过期", code=401)
    return success(info)


@app.get("/api/get_user_info", response_model=ApiResponse[BasicUserInfo])
async def get_user_info(bduss: str):
    client = await client_cache.get(bduss)
    results = await client.get_self_info(ReqUInfo.ALL)
    if not results or getattr(results, "user_id", 0) == 0:
        return failed("用户不存在", 400)
    baidu_uk = blcp.user_id2bduk(results.user_id)
    results.__setattr__("baidu_uk", baidu_uk)
    return success(results)


@app.get("/api/follow_forums", response_model=ApiResponse[list[ForumItem]])
async def get_follow_forums(bduss: str = Depends(require_bduss)):
    client = await client_cache.get(bduss)
    results = await client.get_self_follow_forums()
    return success(results.objs)


@app.get("/api/search_forums", response_model=ApiResponse[list[ForumCard]])
async def search_forums(word: str = "", bduss: str = Depends(require_bduss)):
    client = await client_cache.get_enhance(bduss)
    results = await client.search_forums(word)
    return success(results.objs)


@app.get("/api/chatroom_list", response_model=ApiResponse[ChatroomList])
async def get_chatroom_list(fid: int, bduss: str = Depends(require_bduss)):
    client = await client_cache.get(bduss)
    results = await client.get_roomlist_by_fid(fid)
    return success(results)


@app.get("/api/chatroom_detail", response_model=ApiResponse[ChatroomDetail])
async def get_chatroom_detail(chatroom_id: int, bduss: str = Depends(require_bduss)):
    client = await client_cache.get(bduss)
    results = await client.get_chatroom_detail(chatroom_id)
    return success(results)


@app.get("/api/chatroom_msgs", response_model=ApiResponse[list[ChatroomMsgItem]])
async def get_chatroom_msgs(chatroom_id: int,
                            msgid_end: int | None = LONG_MAX,
                            count: int = -20, bduss: str = Depends(require_bduss)):
    client = await client_cache.get_enhance(bduss)
    results = await client.get_chatroom_msgs(chatroom_id, msgid_end, count)
    return success(results.objs)


@app.get("/api/chatroom_blocks", response_model=ApiResponse[list[ChatroomBlockItem]])
async def get_chatroom_blocks(chatroom_id: int,
                              pn: int = 1,
                              rn: int = 15, bduss: str = Depends(require_bduss)):
    client = await client_cache.get(bduss)
    results = await client.get_chatroom_blocks(chatroom_id, pn, rn)
    return success(results.objs)


@app.post("/api/join_chatroom", response_model=ApiResponse[bool])
async def join_chatroom(chatroom_id: int, bduss: str = Depends(require_bduss)):
    client = await client_cache.get(bduss)
    if not client.account.user.uk:
        results = await client.join_chatroom(chatroom_id)
        return success(bool(results))
    return success(True)


@app.post("/api/send_chatroom_msg", response_model=ApiResponse[bool])
async def send_chatroom_msg(body: SendChatroomMsgBody, bduss: str = Depends(require_bduss)):
    client = await client_cache.get_enhance(bduss)
    if body.msg_type == 0:
        results = await client.send_chatroom_text_msg(
            chatroom_id=body.chatroom_id,
            fid=body.fid,
            text=body.text,
            at_user_ids=body.at_user_ids,
            robot=body.robot,
        )
        return success(bool(results))
    elif body.msg_type == 1:
        img_info = ImageInfo(
            img_url=body.img_url,
            img_thumbnail_url=body.thumbnail_url,
            img_width=body.img_width,
            img_height=body.img_height
        )
        results = await client.send_chatroom_img_msg(
            chatroom_id=body.chatroom_id,
            fid=body.fid,
            img_info=img_info,
            at_user_ids=body.at_user_ids,
            robot=body.robot,
        )
        return success(bool(results))
    else:
        return failed(f"msg_type不支持: {body.msg_type}", 400)


@app.post("/api/withdraw_chatroom_msg", response_model=ApiResponse[bool])
async def withdraw_chatroom_msg(body: WithdrawChatroomMsgBody, bduss: str = Depends(require_bduss)):
    client = await client_cache.get_enhance(bduss)
    results = await client.withdraw_chatroom_msg(
        fid=body.fid,
        chatroom_id=body.chatroom_id,
        msg_id=body.msg_id,
        msg_key=body.msg_key,
    )
    return success(bool(results))


@app.post("/api/upload_chatroom_image", response_model=ApiResponse[UploadChatroomImageResult])
async def upload_chatroom_image(body: UploadChatroomImageBody, bduss: str = Depends(require_bduss)):
    client = await client_cache.get_enhance(bduss)
    result = await client.upload_chatroom_image(
        chatroom_id=body.chatroom_id,
        img_format=body.img_format,
        img_width=body.img_width,
        img_height=body.img_height,
        img_data=body.img_data,
    )
    return success(result)


@app.get("/api/get_ui_config", response_model=ApiResponse[UIConfig])
async def get_ui_config():
    ui_config = load_ui_config()
    if not ui_config:
        default_ui_config = build_default_ui_config()
        ui_config = save_ui_config(default_ui_config)
    return success(ui_config)


@app.post("/api/set_ui_config", response_model=ApiResponse[UIConfig])
async def set_ui_config(body: UIConfig, request: Request):
    ui_config = save_ui_config(body)
    activated_bduss = load_activated_bduss(ui_config)
    if activated_bduss:
        request.session["bduss"] = activated_bduss
    else:
        _clear_session_auth(request)
    return success(ui_config)
