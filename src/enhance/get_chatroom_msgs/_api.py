from __future__ import annotations

import time
from sys import maxsize as LONG_MAX

from aiotieba.api import get_chatroom_msgs as _orig_api
from aiotieba.const import CHAT_VERSION
from aiotieba.core import CHAT_APPID, CHAT_SDK_VERSION
from aiotieba.core import HttpCore
from aiotieba.helper.crypto import sign


async def request(
        http_core: HttpCore,
        chatroom_id: int,
        msgid_end: int = LONG_MAX,
        count: int = -60) -> _orig_api.ChatroomMsgs:
    data = [
        ("appid", CHAT_APPID),
        ("mcast_id", chatroom_id),
        ("msgid_end", msgid_end),
        ("count", count),
        ("category", 4),
        ("app_version", CHAT_VERSION),
        ("sdk_version", CHAT_SDK_VERSION),
        ("device_id", http_core.account.cuid_galaxy2),
        ("timestamp", int(time.time())),
    ]
    data = sign(data, salt=b"")

    req = http_core.pack_pim_request("/rest/3.0/im/fetch_mcast_msg_client", data, with_cookie=True)

    body = await http_core.net_core.send(req)

    return _orig_api.parse_body(body)
