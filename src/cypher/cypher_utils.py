import base64
import hashlib
import uuid

NOOP_PREFIX = "{noop}"
ENC_PREFIX = "{enc}"
_KEY_SALT = b"hinome32"


def _xor_bytes(data: bytes, key: bytes) -> bytes:
    return bytes(b ^ key[i % len(key)] for i, b in enumerate(data))


def _mac_key() -> bytes:
    mac_str = f"{uuid.getnode():012x}".encode("utf-8")
    return hashlib.sha256(mac_str + _KEY_SALT).digest()


def encode_bduss(raw_bduss: str) -> str:
    val = (raw_bduss or "").strip()
    if not val or val.startswith(NOOP_PREFIX) or val.startswith(ENC_PREFIX):
        return val
    xored = _xor_bytes(val.encode("utf-8"), _mac_key())
    return ENC_PREFIX + base64.urlsafe_b64encode(xored).decode("ascii")


def decode_bduss(stored_bduss: str) -> str:
    val = (stored_bduss or "").strip()
    if not val:
        return ""
    if val.startswith(NOOP_PREFIX):
        return val[len(NOOP_PREFIX):]
    if val.startswith(ENC_PREFIX):
        # noinspection PyBroadException
        try:
            xored = base64.urlsafe_b64decode(val[len(ENC_PREFIX):].encode("ascii"))
            return _xor_bytes(xored, _mac_key()).decode("utf-8")
        except Exception:
            return ""
    return val
