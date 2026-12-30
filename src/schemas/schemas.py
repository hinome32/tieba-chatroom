from typing import Any, Generic, TypeVar

from pydantic import BaseModel, ConfigDict

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ApiResponse(BaseModel, Generic[T]):
    code: int = 0
    message: str = "success"
    data: T | dict[str, Any] | None = None
    ts: int = 1766323260


class BasicUserInfo(ORMModel):
    user_id: int = 0
    tieba_uid: int = 0
    portrait: str = ""
    user_name: str = ""
    nick_name_old: str = ""
    nick_name_new: str = ""
    sign: str = ""
    ip: str = ""
    glevel: int = 0
    gender: str
    age: float = 0.0
    agree_num: int = 0
    fan_num: int = 0
    follow_num: int = 0
    baidu_uk: str = ""


class ForumItem(ORMModel):
    fid: int
    fname: str
    level: int
    is_signed: bool
    today_thread_num: int
    hot_num: int
    member_count: int
    thread_num: int
    avatar: str


class ForumCard(ORMModel):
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


class ChatroomItemRoomInfo(ORMModel):
    forum_id: str
    forum_name: str
    group_id: str
    name: str
    avatar: str
    unread_num: str


class ChatroomItemMsgInfo(ORMModel):
    from_uid: str
    from_name: str
    content: str
    msg_id: str
    msg_time: str
    special_msg: str
    special_msg_type: str


class ChatroomItemAtInfo(ORMModel):
    at_count_all: str
    at_all_msg_count: str
    at_single_msg_count: str
    at_all_msg_list: list[Any]
    at_single_msg_list: list[Any]


class ChatroomItem(ORMModel):
    room_id: int
    room_info: ChatroomItemRoomInfo
    msg_info: ChatroomItemMsgInfo
    jump_url: str
    room_weight: int
    at_info: ChatroomItemAtInfo | list[Any] = []


class ChatroomGroupItem(ORMModel):
    group_id: int
    group_name: str
    group_weight: int


class ChatroomList(ORMModel):
    room_list: list[ChatroomItem]
    room_groups: list[ChatroomGroupItem]


class ChatroomDetail(ORMModel):
    room_id: int
    announce: str
    avatar: str
    chat_threshold: int
    err: Any | None
    fid: int
    fname: str
    member_num: int
    name: str
    robots: list[Any]


class ChatroomMsgItem(ORMModel):
    msg_id: int
    msg_key: str
    msg_type: int
    user_id: int
    content: dict[str, Any]
    text: str
    create_time: int


class ChatroomBlockItem(ORMModel):
    user_name: str
    nick_name_new: str
    portrait: str
    approx_end_dt: str


class SendChatroomMsgBody(BaseModel):
    fid: int
    chatroom_id: int
    msg_type: int = 0
    text: str = ""
    img_url: str = None
    thumbnail_url: str = None
    img_width: int = 0
    img_height: int = 0
    at_user_ids: list[int] | None = None
    robot: int = -1


class WithdrawChatroomMsgBody(BaseModel):
    fid: int
    chatroom_id: int
    msg_id: int
    msg_key: str


class BdussBody(BaseModel):
    bduss: str


class ImageInfo(BaseModel):
    img_url: str
    img_thumbnail_url: str
    img_width: int
    img_height: int


class SendChatroomMsgResult(BaseModel):
    msg_id: int
    msg_key: str


class UploadChatroomImageBody(BaseModel):
    chatroom_id: int
    img_format: str
    img_width: int
    img_height: int
    img_data: str


class UploadChatroomImageResult(BaseModel):
    img_url: str
    img_thumbnail_url: str
    img_width: int
    img_height: int


class UIConfig(BaseModel):
    theme_list: list = []
    bduss_list: list = []
