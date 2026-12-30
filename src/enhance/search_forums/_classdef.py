from __future__ import annotations

from collections.abc import Mapping

import dataclasses as dcs
from aiotieba.api._classdef import Containers
from aiotieba.exception import TbErrorExt
from typing import Self


@dcs.dataclass
class PcSearchForumCard:
    """
    搜索吧卡片信息

    Attributes:
        fid (int): 贴吧id
        fname (str): 贴吧名
        avatar (str): 贴吧头像链接
        day_thread_num (int): 贴吧每日发贴量
        is_official (str): 是否是官方
        member_count (int): 贴吧关注数
        post_num (int): 贴吧总发贴量
        slogan (str): 贴吧签名
        thread_count (int): 贴吧总发贴量(含回复贴)
        thread_num (int): 贴吧主题贴总发贴量
    """

    fid: int = 0
    fname: str = ""
    avatar: str = ""
    day_thread_num: int = 0
    is_official: bool = False
    member_count: int = 0
    post_num: int = 0
    slogan: str = ""
    thread_count: int = 0
    thread_num: int = 0

    @classmethod
    def from_json(cls, data_map: Mapping) -> Self:
        fid = int(data_map.get("forum_id", 0))
        fname = str(data_map.get("forum_name", ""))
        avatar = str(data_map.get("avatar", ""))
        day_thread_num = int(data_map.get("day_thread_num", 0))
        is_official = bool(int(data_map.get("is_official", 0)))
        member_count = int(data_map.get("member_count", 0))
        post_num = int(data_map.get("post_num", 0))
        slogan = str(data_map.get("slogan", ""))
        thread_count = int(data_map.get("thread_count", 0))
        thread_num = int(data_map.get("thread_num", 0))
        return cls(
            fid=fid,
            fname=fname,
            avatar=avatar,
            day_thread_num=day_thread_num,
            is_official=is_official,
            member_count=member_count,
            post_num=post_num,
            slogan=slogan,
            thread_count=thread_count,
            thread_num=thread_num,
        )

    def __eq__(self, obj: PcSearchForumCard) -> bool:
        return self.fid == obj.fid

    def __hash__(self) -> int:
        return self.fid


@dcs.dataclass
class PcSearchForumCards(TbErrorExt, Containers[PcSearchForumCard]):
    """
    贴吧卡片列表

    Attributes:
        objs (list[PcSearchForumCard]): 贴吧卡片列表
        err (Exception | None): 捕获的异常
    """

    @classmethod
    def from_json(cls, data_map: Mapping) -> Self:
        objs = [PcSearchForumCard.from_json(m) for m in data_map["forum_cards"]]
        return cls(objs)
