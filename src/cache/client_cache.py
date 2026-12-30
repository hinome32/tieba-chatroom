import asyncio
import hashlib
import aiotieba as tb
from src.enhance.client import EnhanceClient


class ClientCacheManager:
    def __init__(self) -> None:
        self.base_clients: dict[str, tb.Client] = {}
        self.enhance_clients: dict[str, EnhanceClient] = {}
        self._lock = asyncio.Lock()

    @staticmethod
    def _key(bduss: str) -> str:
        return hashlib.sha256(bduss.strip().encode("utf-8")).hexdigest()

    async def get(self, bduss: str) -> tb.Client:
        k = self._key(bduss)
        if k in self.base_clients:
            return self.base_clients[k]
        async with self._lock:
            if k in self.base_clients:
                return self.base_clients[k]
            client = tb.Client(bduss.strip())
            if hasattr(client, "__aenter__"):
                await client.__aenter__()
            self.base_clients[k] = client
            return client

    async def get_enhance(self, bduss: str) -> EnhanceClient:
        k = self._key(bduss)
        if k in self.enhance_clients:
            return self.enhance_clients[k]
        async with self._lock:
            if k in self.enhance_clients:
                return self.enhance_clients[k]
            client = EnhanceClient(bduss.strip())
            if hasattr(client, "__aenter__"):
                await client.__aenter__()
            self.enhance_clients[k] = client
            return client

    async def remove_bduss(self, bduss: str) -> None:
        k = self._key(bduss)
        async with self._lock:
            b = self.base_clients.pop(k, None)
            e = self.enhance_clients.pop(k, None)
        for c in (b, e):
            if c is not None:
                await self._close_one(c)

    async def close_all(self) -> None:
        async with self._lock:
            all_clients = list(self.base_clients.values()) + list(self.enhance_clients.values())
            self.base_clients.clear()
            self.enhance_clients.clear()
        for c in all_clients:
            await self._close_one(c)

    @staticmethod
    async def _close_one(client: object) -> None:
        # noinspection PyBroadException
        try:
            if hasattr(client, "__aexit__"):
                await client.__aexit__(None, None, None)
            elif hasattr(client, "close"):
                res = client.close()
                if asyncio.iscoroutine(res):
                    await res
        except Exception:
            pass


client_cache = ClientCacheManager()
