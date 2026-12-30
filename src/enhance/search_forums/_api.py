from __future__ import annotations

import json

import yarl
from aiotieba.const import WEB_BASE_HOST
from aiotieba.core import HttpCore
from aiotieba.exception import TiebaServerError
from aiotieba.helper.crypto import PC_SALT, sign

from ._classdef import PcSearchForumCards


def parse_body(body: bytes) -> PcSearchForumCards:
    res_json = json.loads(body)
    if code := res_json["error_code"] != '0':
        raise TiebaServerError(code, res_json["error_msg"])

    forum_cards = PcSearchForumCards.from_json(res_json)

    return forum_cards


async def request(http_core: HttpCore, word: str = "") -> PcSearchForumCards:
    params = [
        ("word", word),
        ("subapp_type", "pc"),
        ("_client_type", 20),
    ]
    params = sign(params, salt=PC_SALT)

    http_request = http_core.pack_web_get_request(
        yarl.URL.build(scheme="https", host=WEB_BASE_HOST, path="/c/s/searchSug_pc"), params
    )

    body = await http_core.net_core.send(http_request)
    return parse_body(body)
