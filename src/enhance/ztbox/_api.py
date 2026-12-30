from __future__ import annotations

import gzip
import json
import time
from typing import Any

import aiohttp
import yarl
from aiotieba.const import LATEST_VERSION
from aiotieba.core import CHAT_APPID, CHAT_SDK_VERSION
from aiotieba.core import HttpCore
from aiotieba.exception import BoolResponse, TiebaServerError


def decode_body(raw_bytes: bytes) -> str:
    """将 0x75 0x7B 还原为 0x1F 0x8B 后解压"""
    buf = bytearray(raw_bytes)
    if len(buf) >= 2:
        buf[0] = 0x1F
        buf[1] = 0x8B
    return gzip.decompress(bytes(buf)).decode("utf-8", errors="replace")


def encode_body(payload: dict | str | bytes) -> bytes:
    """将字典、JSON 字符串或字节编码为请求体：GZIP 压缩后替换前两字节为 0x75 0x7B"""
    if isinstance(payload, dict):
        raw_bytes = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    elif isinstance(payload, str):
        raw_bytes = payload.encode("utf-8")
    else:
        raw_bytes = payload

    gz_bytes = bytearray(gzip.compress(raw_bytes))
    if len(gz_bytes) >= 2:
        gz_bytes[0] = 0x75
        gz_bytes[1] = 0x7B
    return bytes(gz_bytes)


def parse_body(body: bytes) -> BoolResponse:
    res_json = json.loads(body)
    if code := int(res_json["error"]):
        raise TiebaServerError(code, res_json["err_msg"])

    return BoolResponse()


def construct_request_data(
        http_core: HttpCore,
        msg_id: int,
        msg_size: int,
        msg_key: str,
) -> dict[str, Any]:
    now_ms = int(time.time() * 1000)
    endtime = now_ms + 500
    cost_time = "500"
    my_imuk = http_core.account.user.uk
    sdk_version = CHAT_SDK_VERSION
    appid = CHAT_APPID

    event_list = json.dumps(
        [
            {"event": "CClickSendBegin", "timestamp_ms": 0},
            {"event": "CSendBegin", "timestamp_ms": 0},
            {"event": "CIMSendBegin", "timestamp_ms": now_ms},
        ],
        ensure_ascii=False,
        separators=(",", ":"),
    )

    return {
        "metadata": {
            "uploadtime": str(now_ms),
        },
        "isreal": "1",
        "data": [
            {
                "id": "3035",
                "timestamp": str(now_ms),
                "idtype": "1",
                "type": "0",
                "content": {
                    "type": "sendmessage",
                    "value": "0",
                    "ext": {
                        "role": "1",
                        "package_name": "imsdk",
                        "appid": appid,
                        "starttime": str(now_ms),
                        "endtime": str(endtime),
                        "cost_time": cost_time,
                        "error_code": "0",
                        "error_msg": "server msg is null",
                        "sdk_version": str(sdk_version),
                        "res_type": "81",
                        "isgroup": "4",
                        "category": 4,
                        "businessType": 0,
                        "my_imuk": my_imuk,
                        "method_id": 55,
                        "msg_id": msg_id,
                        "msg_size": msg_size,
                        "notify_id": 0,
                        "msg_key": msg_key,
                        "debug_info": {
                            "event_list": event_list,
                        },
                    },
                },
            }
        ],
    }


async def send_request(http_core: HttpCore, request_data: dict[str, Any]) -> BoolResponse:
    HOST = "tcbox.baidu.com"
    PATH = "/ztbox"

    params = {
        "action": "zubc",
        "appname": "imsdk",
        "uid": http_core.account.cuid_galaxy2,
        "ua": f"1080_2201_android_{LATEST_VERSION}_480",
        "appversion": LATEST_VERSION,
    }
    headers = {
        "nb": "1",
        "User-Agent": (
            "Mozilla/5.0 (Linux; Android 13; sdk_gphone_x86_64 Build/TE1A.220922.034; wv) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/103.0.5060.71 Mobile Safari/537.36"
        ),
        "Content-Type": "application/octet-stream",
        "Host": f"{HOST}",
        "Connection": "Keep-Alive",
        "Accept-Encoding": "gzip",
    }

    body = encode_body(request_data)
    headers["Content-Length"] = str(len(body))

    http_send_request = aiohttp.ClientRequest(
        aiohttp.hdrs.METH_POST,
        yarl.URL.build(scheme="https", host=HOST, path=PATH, port=443),
        headers=headers,
        params=params,
        data=body,
        proxy=http_core.net_core.proxy.url,
        proxy_auth=http_core.net_core.proxy.auth,
        ssl=False,
    )
    body = await http_core.net_core.send(http_send_request)

    parse_body(body)

    return BoolResponse()


async def request(
        http_core: HttpCore,
        msg_id: int,
        msg_size: int,
        msg_key: str, ) -> BoolResponse:
    request_data = construct_request_data(
        http_core=http_core,
        msg_id=msg_id,
        msg_size=msg_size,
        msg_key=msg_key, )

    response = await send_request(http_core, request_data)

    return response
