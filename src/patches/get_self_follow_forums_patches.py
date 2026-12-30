from typing import Mapping, Any

from aiotieba.api import get_self_follow_forums

SelfFollowForum = get_self_follow_forums.SelfFollowForum


def apply_patches() -> None:
    """集中应用所有第三方库的非侵入式补丁"""
    _patch_get_self_follow_forums()


def _patch_get_self_follow_forums() -> None:
    # 防止重复打补丁（幂等性保护）
    if getattr(SelfFollowForum, "_is_patched", False):
        return

    # 1. 设置默认类属性，防止访问未经过 from_json 实例化的对象时报错
    SelfFollowForum.avatar = ""

    # 2.
    # 备份原始的 from_json 方法
    # 备份原 print 格式
    _orig_from_json = SelfFollowForum.from_json
    _orig_repr = SelfFollowForum.__repr__

    # 3.
    # 定义扩展后的 from_json
    # 自定义 print 输出格式，把 avatar 拼在最后
    def _patched_from_json(cls: type[Any], data_map: Mapping[str, Any]) -> Any:
        instance = _orig_from_json(data_map)
        instance.avatar = data_map.get("avatar", "")
        return instance

    def _patched_repr(self: Any) -> str:
        base_str = _orig_repr(self)
        if base_str.endswith(")"):
            return f"{base_str[:-1]}, avatar={self.avatar!r})"
        return base_str

    # 4. 替换方法并打上已修改标记
    SelfFollowForum.from_json = classmethod(_patched_from_json)
    SelfFollowForum.__repr__ = _patched_repr
    SelfFollowForum._is_patched = True
