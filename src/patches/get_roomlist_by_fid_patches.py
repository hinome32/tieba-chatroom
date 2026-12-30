import dataclasses as dcs
from typing import Mapping, Any, Self

from aiotieba.api import get_roomlist_by_fid

RoomList = get_roomlist_by_fid.RoomList


@dcs.dataclass
class RoomGrop:
    group_id: int
    group_name: str
    group_weight: int

    @classmethod
    def from_json(cls, data_map: Mapping[str, Any]) -> Self:
        return cls(
            group_id=int(data_map["group_id"]),
            group_name=str(data_map["group_name"]),
            group_weight=int(data_map["group_weight"]),
        )


def apply_patches() -> None:
    """集中应用所有第三方库的非侵入式补丁"""
    _patch_get_roomlist_by_fid()


def _patch_get_roomlist_by_fid() -> None:
    # 防止重复打补丁（幂等性保护）
    if getattr(RoomList, "_is_patched", False):
        return

    # 1. 设置默认类属性，防止访问未经过 from_json 实例化的对象时报错
    RoomList.room_groups = []

    # 2.
    # 备份原始的 from_json 方法
    # 备份原 print 格式
    _orig_from_json = RoomList.from_json
    _orig_repr = RoomList.__repr__

    # 3.
    # 定义扩展后的 from_json
    # 自定义 print 输出格式，把新增属性拼在最后
    def _patched_from_json(cls: type[Any], data_map: Mapping[str, Any]) -> Any:
        instance = _orig_from_json(data_map)
        room_groups: list[RoomGrop] = []
        for x in data_map["list"]:
            room_groups.append(RoomGrop.from_json(x))
        instance.room_groups = room_groups
        return instance

    def _patched_repr(self: Any) -> str:
        base_str = _orig_repr(self)
        room_groups = getattr(self, "room_groups", None)
        extra = f"room_groups={room_groups!r}"
        if base_str.endswith(")"):
            return f"{base_str[:-1]}, {extra})"
        return f"{base_str}, {extra}"

    # 4. 替换方法并打上已修改标记
    RoomList.from_json = classmethod(_patched_from_json)
    RoomList.__repr__ = _patched_repr
    RoomList._is_patched = True
