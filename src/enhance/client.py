import logging
from collections.abc import Iterable
from sys import maxsize as LONG_MAX

import aiotieba
from aiotieba.api import get_chatroom_msgs
from aiotieba.api import get_forum_level
from aiotieba.api import init_zid
from aiotieba.api import login
from aiotieba.api import withdraw_chatroom_msg
from aiotieba.enums import (
    ReqUInfo,
    BlcpStatus,
)
from aiotieba.exception import *
from aiotieba.helper import handle_exception
from aiotieba.helper.crypto import user_id2bduk

from src.schemas.schemas import (
    ImageInfo,
    SendChatroomMsgResult,
    UploadChatroomImageResult
)
from . import get_chatroom_msgs as get_chatroom_msgs_enhanced
from . import search_forums
from . import send_chatroom_msg as send_chatroom_msg_enhanced
from . import upload_chatroom_image
from . import ztbox


class EnhanceClient(aiotieba.Client):
    """
    增强版贴吧客户端
    """

    @handle_exception(get_chatroom_msgs.ChatroomMsgs)
    async def get_chatroom_msgs(self,
                                chatroom_id: int,
                                msgid_end: int = LONG_MAX,
                                count: int = -60) -> get_chatroom_msgs.ChatroomMsgs:
        """
        获取吧群最近60条消息

        Args:
            chatroom_id (int): 聊天室id
            msgid_end (int): 最后的消息id
            count (int): 取消息最大数量

        Returns:
            ChatroomMsgs: 吧群消息列表
        """
        msgs = await get_chatroom_msgs_enhanced.request(
            self._http_core,
            chatroom_id,
            msgid_end,
            count)

        return msgs

    @handle_exception(search_forums.PcSearchForumCards)
    async def search_forums(self, word: str = "") -> search_forums.PcSearchForumCards:
        """
        搜索贴吧卡片列表

        Args:
            word (str): 关键字

        Returns:
            PcSearchForumCards: 贴吧卡片列表
        """
        cards = await search_forums.request(
            self._http_core,
            word)

        return cards

    @handle_exception(SendChatroomMsgResult, ok_log_level=logging.INFO)
    async def send_chatroom_img_msg(
            self,
            chatroom_id: int,
            fid: int,
            img_info: ImageInfo,
            at_user_ids: Iterable[int] | None = None,
            robot: int = -1
    ) -> SendChatroomMsgResult:
        """
        向吧群发送图片，仅限简单图片
        如需要@他人需要指定at_user_ids
        如需与bot交互需要指定at_user_ids和robot

        Args:
            chatroom_id (int): 聊天室id
            fid (int): 吧id
            img_info (ImageInfo): 待发送图片信息
            at_user_ids (Iterable[int], optional): 需要@的人的user_id列表
            robot (int, optional): 机器人技能id 机器人靠此分辨指令而非text内容 可通过`get_chatroom_detail`获取

        Returns:
            BoolResponse: True成功 False失败
        """

        if not self.account.zid:
            zid = await init_zid.request(self._http_core)
            self.account.zid = zid

        if not self.account.user.nick_name_new:
            await self.get_self_info(ReqUInfo.ALL)

        if self._blcp_core.status is not BlcpStatus.LOGGED_IN:
            await self.join_chatroom(chatroom_id)

        level_info = await get_forum_level.request_http(self._http_core, fid)
        level = level_info.user_level

        # 处理@
        at_data = []
        if at_user_ids:
            for count, user_id in enumerate(at_user_ids):
                at_user = await self.get_user_info(user_id, ReqUInfo.NICK_NAME_NEW | ReqUInfo.PORTRAIT)
                at_data.append({
                    "at_type": "user",
                    "at_baidu_uk": user_id2bduk(user_id),
                    "at_name": at_user.nick_name,
                    "at_portrait": at_user.portrait,
                    "position": str(count),
                })

        return await send_chatroom_msg_enhanced.request(
            self._blcp_core,
            chatroom_id=chatroom_id,
            text="",
            fid=fid,
            level=level,
            content_type=1,
            img_url=img_info.img_url,
            img_thumbnail_url=img_info.img_thumbnail_url,
            img_width=img_info.img_width,
            img_height=img_info.img_height,
            atdata=at_data,
            robot=robot)

    @handle_exception(SendChatroomMsgResult, ok_log_level=logging.INFO)
    async def send_chatroom_text_msg(
            self,
            chatroom_id: int,
            fid: int,
            text: str,
            at_user_ids: Iterable[int] | None = None,
            robot: int = -1
    ) -> SendChatroomMsgResult:
        """
        向吧群发送信息，仅限简单文本
        如需要@他人需要指定at_user_ids
        如需与bot交互需要指定at_user_ids和robot

        Args:
            chatroom_id (int): 聊天室id
            fid (int): 吧id
            text (str): 待发送内容
            at_user_ids (Iterable[int], optional): 需要@的人的user_id列表
            robot (int, optional): 机器人技能id 机器人靠此分辨指令而非text内容 可通过`get_chatroom_detail`获取

        Returns:
            BoolResponse: True成功 False失败
        """

        if not self.account.zid:
            zid = await init_zid.request(self._http_core)
            self.account.zid = zid

        if not self.account.user.nick_name_new:
            await self.get_self_info(ReqUInfo.ALL)

        if not self.account.user.uk:
            await self.join_chatroom(chatroom_id)

        level_info = await get_forum_level.request_http(self._http_core, fid)
        level = level_info.user_level

        # 处理@
        at_data = []
        if at_user_ids:
            for count, user_id in enumerate(at_user_ids):
                at_user = await self.get_user_info(user_id, ReqUInfo.NICK_NAME_NEW | ReqUInfo.PORTRAIT)
                at_data.append({
                    "at_type": "user",
                    "at_baidu_uk": user_id2bduk(user_id),
                    "at_name": at_user.nick_name,
                    "at_portrait": at_user.portrait,
                    "position": str(count),
                })

        return await send_chatroom_msg_enhanced.request(
            self._blcp_core,
            chatroom_id=chatroom_id,
            text=text,
            fid=fid,
            level=level,
            content_type=0,
            img_url="",
            img_thumbnail_url="",
            img_width=0,
            img_height=0,
            atdata=at_data,
            robot=robot)

    @handle_exception(BoolResponse)
    async def withdraw_chatroom_msg(self,
                                    fid: int,
                                    chatroom_id: int,
                                    msg_id: int,
                                    msg_key: str,
                                    ) -> BoolResponse:
        """
        撤回吧群消息

        Args:
            fid (int): 吧id
            chatroom_id (int): 聊天室id
            msg_id (int): 消息id
            msg_key (str): 消息key

        Returns:
            BoolResponse: True成功 False失败

        Note:
            高频率调用会触发限流
        """
        user, tbs = await login.request(self._http_core)
        self.account.user |= user
        self.account.tbs = tbs
        return await withdraw_chatroom_msg.request(
            self._http_core,
            fid, chatroom_id,
            msg_id, msg_key,
            self.account.user.user_id
        )

    @handle_exception(BoolResponse)
    async def init_zid(self) -> BoolResponse:
        """
        初始化init_zid

        Returns:
            BoolResponse: True成功 False失败

        """
        zid = await init_zid.request(self._http_core)
        self.account.zid = zid
        return BoolResponse()

    @handle_exception(BoolResponse)
    async def send_message_ztbox(self,
                                 msg_id: int,
                                 msg_key: str,
                                 ) -> BoolResponse:

        return await ztbox.request(
            self._http_core,
            msg_id=msg_id,
            msg_size=1,
            msg_key=msg_key
        )

    @handle_exception(UploadChatroomImageResult)
    async def upload_chatroom_image(self,
                                    chatroom_id: int,
                                    img_format: str,
                                    img_width: int = 300,
                                    img_height: int = 300,
                                    img_data: str = "",
                                    ) -> UploadChatroomImageResult:

        if not self.account.user.uk:
            await self.join_chatroom(chatroom_id)

        return await upload_chatroom_image.request(
            http_core=self._http_core,
            img_format=img_format,
            img_width=img_width,
            img_height=img_height,
            img_data=img_data
        )
