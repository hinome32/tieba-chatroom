from __future__ import annotations

import base64
import hashlib
import json
import time
from dataclasses import dataclass
from typing import Any

import aiohttp
import yarl
from aiotieba.core import HttpCore
from aiotieba.core.blcp import CHAT_APPID
from aiotieba.exception import BoolResponse, TiebaServerError

from src.schemas.schemas import UploadChatroomImageResult


@dataclass
class GenerateResponseResult:
    authorization: str
    date: str
    put_url: str
    get_url: str
    thumb_url: str
    thumb_width: str
    thumb_height: str


def md5_hex(text: str) -> str:
    return hashlib.md5(text.encode("utf-8")).hexdigest()


def parse_generate_body(body: bytes) -> GenerateResponseResult:
    res_json = json.loads(body)
    response_params = res_json["response_params"]
    if code := int(response_params["error_code"]):
        raise TiebaServerError(code, response_params["error_msg"])

    return GenerateResponseResult(
        authorization=response_params["authorization"],
        date=response_params["date"],
        put_url=response_params["put_url"],
        get_url=response_params["get_url"],
        thumb_url=response_params["thumb_url"],
        thumb_width=response_params["thumb_width"],
        thumb_height=response_params["thumb_height"],
    )


def construct_generate_request_data(
        http_core: HttpCore,
        img_content_type: str,
        img_format: str,
        img_width: int,
        img_height: int,
        img_length: int
) -> dict[str, Any]:
    appid = CHAT_APPID
    uk = http_core.account.user.uk
    content_type = img_content_type
    cuid = http_core.account.cuid_galaxy2
    login_type = 11
    bduss = http_core.account.BDUSS
    xd_client_id = http_core.account.client_id or "wappc_1653660000000_123"
    req_source = 1
    timestamp = int(time.time())
    form_data = {
        "appid": str(appid),
        "uk": uk,
        "content_length": str(img_length),
        "api_version": "1",
        "req_source": str(req_source),
        "img_width": str(img_width),
        "img_height": str(img_height),
        "timestamp": str(timestamp),
        "cuid": cuid,
        "account_type": str(login_type),
    }
    if content_type:
        form_data["content_type"] = content_type
    if img_format:
        form_data["format"] = img_format
    if login_type == 6:
        form_data["token"] = bduss
    elif login_type == 11 and xd_client_id:
        form_data["client_id"] = xd_client_id

    sign = md5_hex(f"{timestamp}{bduss}{appid}")
    form_data["sign"] = sign

    return form_data


async def send_generate_request(http_core: HttpCore, request_data: dict[str, Any]) -> GenerateResponseResult:
    HOST = "pim.baidu.com"
    PATH = "/rest/3.0/im/bos/generate_bos_url"
    BDUSS = http_core.account.BDUSS
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Linux; Android 13; sdk_gphone_x86_64 Build/TE1A.220922.034; wv) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/103.0.5060.71 Mobile Safari/537.36"
        ),
        "Content-Type": "application/x-www-form-urlencoded",
        "Host": f"{HOST}",
        "Cookie": f"BDUSS={BDUSS}"
    }

    send_request = aiohttp.ClientRequest(
        aiohttp.hdrs.METH_POST,
        yarl.URL.build(scheme="https", host=HOST, path=PATH, port=443),
        headers=headers,
        data=request_data,
        proxy=http_core.net_core.proxy.url,
        proxy_auth=http_core.net_core.proxy.auth,
        ssl=False,
    )
    body = await http_core.net_core.send(send_request)

    result = parse_generate_body(body)

    return result


async def send_upload_request(http_core: HttpCore,
                              put_url: str,
                              authorization: str,
                              date: str,
                              content_type: str,
                              img_bytes: bytes
                              ) -> BoolResponse:
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Linux; Android 13; sdk_gphone_x86_64 Build/TE1A.220922.034; wv) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/103.0.5060.71 Mobile Safari/537.36"
        ),
        "Content-Type": content_type,
        "Authorization": authorization,
        "Date": date,
        "x-bce-date": date,
    }

    send_request = aiohttp.ClientRequest(
        aiohttp.hdrs.METH_PUT,
        yarl.URL(put_url),
        headers=headers,
        data=img_bytes,
        proxy=http_core.net_core.proxy.url,
        proxy_auth=http_core.net_core.proxy.auth,
        ssl=False,
    )

    await http_core.net_core.send(send_request)

    return BoolResponse()


async def request(
        http_core: HttpCore,
        img_format: str,
        img_width: int,
        img_height: int,
        img_data: str
) -> UploadChatroomImageResult:
    media_type = ""
    base64_str = ""
    if ',' in img_data:
        media_type = img_data.split(',', 1)[0].replace("data:", "").replace(";base64", "").strip()
        base64_str = img_data.split(',', 1)[1].strip()

    missing_padding = len(base64_str) % 4
    if missing_padding:
        base64_str += '=' * (4 - missing_padding)

    img_bytes = base64.b64decode(base64_str)

    generate_request_data = construct_generate_request_data(
        http_core=http_core,
        img_content_type=media_type,
        img_format=img_format,
        img_width=img_width,
        img_height=img_height,
        img_length=len(img_bytes)
    )

    result = await send_generate_request(http_core, generate_request_data)

    await send_upload_request(
        http_core=http_core,
        put_url=result.put_url,
        authorization=result.authorization,
        date=result.date,
        content_type=media_type,
        img_bytes=img_bytes
    )

    return UploadChatroomImageResult(
        img_url=result.get_url,
        img_thumbnail_url=result.thumb_url,
        img_width=result.thumb_width,
        img_height=result.thumb_height,
    )
