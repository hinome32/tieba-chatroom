import { el } from "./config.js";
import { state } from "./state.js";
import { api } from "./api.js";
import { escapeHtml, escapeAttr } from "./utils.js";

let onRoomSelectHandler = null;
let onRoomTipHandler = null;

export function setOnRoomSelect(handler) {
    onRoomSelectHandler = handler;
}

export function setOnRoomTip(handler) {
    onRoomTipHandler = handler;
}

export function resetChatroomsPanel(placeholderText = "点击左侧任意贴吧卡片查看聊天频道") {
    el.roomListTitle.textContent = "聊天频道";
    el.roomContainer.innerHTML = `<div class="empty">${escapeHtml(placeholderText)}</div>`;
}

export function normalizeChatroomPayload(payload) {
    if (Array.isArray(payload)) {
        return { roomList: payload, roomGroups: [] };
    }
    if (payload && typeof payload === "object") {
        return {
            roomList: Array.isArray(payload.room_list) ? payload.room_list : [],
            roomGroups: Array.isArray(payload.room_groups) ? payload.room_groups : []
        };
    }
    return { roomList: [], roomGroups: [] };
}

function renderSingleRoomItem(room, fallbackFname, groupName) {
    const roomId = room.room_id ?? "";
    const info = room.room_info || room;
    const lastMsg = room.msg_info || null;
    const rawName = info.name || "未命名频道";
    const rawForumName = info.forum_name || fallbackFname || "";
    const rawForumId = Number(info.forum_id || state.selectedFid || 0);
    const resolvedGroupName = groupName || "未分组";
    const name = escapeHtml(rawName);
    const forumName = escapeHtml(rawForumName);
    const avatar = escapeAttr(info.avatar || "");
    const unread = Number(info.unread_num || 0);
    const isActive = String(state.selectedRoomId) === String(roomId);
    const latestText = lastMsg && lastMsg.content
        ? `${escapeHtml(lastMsg.from_name || "")}${lastMsg.from_name ? "：" : ""}${escapeHtml(lastMsg.content)}`
        : "";

    return `
      <div class="room-item ${isActive ? "active" : ""}" data-room-id="${escapeAttr(roomId)}" data-fid="${rawForumId}" data-room-name="${escapeAttr(rawName)}" data-forum-name="${escapeAttr(rawForumName)}" data-group-name="${escapeAttr(resolvedGroupName)}">
        <div class="room-left">
          <img class="avatar" src="${avatar}" alt="${name}" />
          <div>
            <div class="room-name-row">
              <span class="room-name">${name}</span>
              <span class="group-badge">${escapeHtml(resolvedGroupName)}</span>
            </div>
            <div class="room-desc">${forumName}${roomId ? " · 房间 " + escapeHtml(roomId) : ""}</div>
            ${latestText ? `<div class="room-desc room-latest-msg">最新：${latestText}</div>` : ""}
          </div>
        </div>
        ${unread > 0 ? `<span class="unread">${unread}</span>` : ""}
      </div>
    `;
}

export function formatRoomLatestPreview(msg) {
    if (!msg) return "";
    if (msg.kind === "image") {
        return msg.senderName ? `${msg.senderName}：[图片]` : "[图片]";
    }
    if (msg.kind === "system") {
        return msg.text || "";
    }
    const content = (msg.text || "").trim();
    if (!content) return "";
    return msg.senderName ? `${msg.senderName}：${content}` : content;
}

export function syncRoomLatestPreview(roomId, latestMsg = null) {
    if (!roomId) return;
    const roomItemEl = Array.from(el.roomContainer.querySelectorAll(".room-item")).find(
        item => String(item.dataset.roomId) === String(roomId)
    );
    if (!roomItemEl) return;

    const infoEl = roomItemEl.querySelector(".room-left > div");
    if (!infoEl) return;

    let latestEl = infoEl.querySelector(".room-latest-msg");
    const previewText = formatRoomLatestPreview(latestMsg);

    if (!previewText) {
        if (latestEl) latestEl.remove();
        return;
    }

    if (!latestEl) {
        latestEl = document.createElement("div");
        latestEl.className = "room-desc room-latest-msg";
        infoEl.appendChild(latestEl);
    }
    latestEl.textContent = `最新：${previewText}`;
}

export async function loadChatrooms(fid, fname) {
    el.roomListTitle.textContent = `${fname ? fname + "吧 - " : ""}聊天频道`;
    el.roomContainer.innerHTML = `<div class="empty">正在加载聊天频道...</div>`;

    try {
        const payload = await api.getChatroomList(fid);
        const { roomList, roomGroups } = normalizeChatroomPayload(payload);

        if (!roomList.length) {
            el.roomContainer.innerHTML = `<div class="empty">该贴吧暂无聊天频道</div>`;
            return;
        }

        const sortedGroups = [...roomGroups].sort(
            (a, b) => Number(b?.group_weight ?? 0) - Number(a?.group_weight ?? 0)
        );
        const groupMap = new Map();
        for (const g of sortedGroups) {
            const gid = String(g?.group_id ?? "");
            if (gid) {
                groupMap.set(gid, {
                    group_id: gid,
                    group_name: g?.group_name || "公共频道",
                    rooms: []
                });
            }
        }

        const ungroupedRooms = [];
        const sortedRooms = [...roomList].sort(
            (a, b) => Number(b?.room_weight ?? 0) - Number(a?.room_weight ?? 0)
        );

        for (const room of sortedRooms) {
            const info = room?.room_info || room || {};
            const rawGroupId = info.group_id !== undefined && info.group_id !== null
                ? String(info.group_id).trim()
                : "";

            if (rawGroupId && groupMap.has(rawGroupId)) {
                groupMap.get(rawGroupId).rooms.push(room);
            } else {
                ungroupedRooms.push({
                    room,
                    label: rawGroupId ? `分组 ${rawGroupId}` : "未分组"
                });
            }
        }

        const sectionsHtml = [];

        for (const group of groupMap.values()) {
            if (!group.rooms.length) continue;
            sectionsHtml.push(`
              <div class="room-group" data-group-id="${escapeAttr(group.group_id)}">
                <div class="room-group-header">
                  <span>分组：${escapeHtml(group.group_name)}</span>
                  <span class="room-group-count">${group.rooms.length} 个频道</span>
                </div>
                <div class="room-group-items">
                  ${group.rooms.map(r => renderSingleRoomItem(r, fname, group.group_name)).join("")}
                </div>
              </div>
            `);
        }

        if (ungroupedRooms.length) {
            sectionsHtml.push(`
              <div class="room-group" data-group-id="ungrouped">
                <div class="room-group-header">
                  <span>分组：未分组</span>
                  <span class="room-group-count">${ungroupedRooms.length} 个频道</span>
                </div>
                <div class="room-group-items">
                  ${ungroupedRooms.map(({ room, label }) => renderSingleRoomItem(room, fname, label)).join("")}
                </div>
              </div>
            `);
        }

        el.roomContainer.innerHTML = sectionsHtml.join("");

        el.roomContainer.querySelectorAll(".avatar").forEach(img => {
            img.addEventListener("error", () => {
                img.style.display = "none";
            });
        });

        el.roomContainer.querySelectorAll(".room-item").forEach(itemEl => {
            itemEl.addEventListener("click", () => {
                const roomId = itemEl.dataset.roomId;
                const roomName = itemEl.dataset.roomName || "聊天频道";
                const roomForumName = itemEl.dataset.forumName || state.selectedFname || "";
                const roomGroupName = itemEl.dataset.groupName || "";
                const itemFid = Number(itemEl.dataset.fid || 0);
                if (itemFid > 0 && !state.selectedFid) {
                    state.selectedFid = itemFid;
                }
                state.selectedRoomId = roomId;
                state.selectedRoomName = roomName;
                state.selectedRoomForumName = roomForumName;
                state.selectedRoomGroupName = roomGroupName;

                el.roomContainer.querySelectorAll(".room-item").forEach(r => r.classList.remove("active"));
                itemEl.classList.add("active");

                if (typeof onRoomSelectHandler === "function") {
                    onRoomSelectHandler(roomId, roomName, roomForumName, roomGroupName);
                }
            });
        });
    } catch (err) {
        el.roomContainer.innerHTML = `<div class="empty error-text">加载频道失败：${escapeHtml(err.message)}</div>`;
    }
}

export async function resolveCurrentFid(roomId) {
    if (Number(state.selectedFid) > 0) {
        return Number(state.selectedFid);
    }
    const detail = await api.getChatroomDetail(roomId);
    const fid = Number(detail?.fid || 0);
    if (fid > 0) {
        state.selectedFid = fid;
        if (!state.selectedFname && detail?.fname) {
            state.selectedFname = detail.fname;
        }
        return fid;
    }
    throw new Error("无法获取当前聊天频道所属贴吧的 fid");
}

export async function joinChatroomIfFirstTime(roomId) {
    const key = String(roomId);
    if (state.joinedRoomIds.has(key)) return;

    try {
        await api.joinChatroom(roomId);
        state.joinedRoomIds.add(key);
    } catch (err) {
        if (typeof onRoomTipHandler === "function") {
            onRoomTipHandler(`加入聊天室提示：${err.message || "请求失败"}`, "error");
        }
    }
}