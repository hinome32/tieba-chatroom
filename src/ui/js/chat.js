import { el, PAGE_SIZE, REFRESH_FETCH_COUNT, AUTO_REFRESH_INTERVAL_MS } from "./config.js";
import { state } from "./state.js";
import { api } from "./api.js";
import {
    safeJsonParse,
    buildAvatarUrl,
    formatMsgTime,
    escapeHtml,
    escapeAttr,
    createAvatarFallback
} from "./utils.js";
import { syncRoomLatestPreview, joinChatroomIfFirstTime, resolveCurrentFid } from "./chatrooms.js";
import { setChatInputEnabled, setFooterTip } from "./composer.js";
import { openImageLightbox } from "./lightbox.js";

export function stopAutoRefresh() {
    if (state.refreshTimer) {
        clearInterval(state.refreshTimer);
        state.refreshTimer = null;
    }
}

export function startAutoRefresh() {
    stopAutoRefresh();
    if (!state.selectedRoomId || !state.autoRefreshEnabled) return;
    state.refreshTimer = setInterval(() => {
        pollLatestMessage();
    }, AUTO_REFRESH_INTERVAL_MS);
}

export function resetChatPanel(placeholderText = "点击中间任意聊天频道进入消息展示区") {
    stopAutoRefresh();
    el.chatTitle.textContent = "消息展示区";
    el.historyBar.style.display = "none";
    el.btnLoadMoreHistory.disabled = true;
    el.historyStatus.textContent = "";
    el.btnJumpLatest.classList.remove("show", "has-new");
    el.msgContainer.innerHTML = `<div class="empty">${escapeHtml(placeholderText)}</div>`;
    setChatInputEnabled(false);
}

function openWithdrawModal(msg) {
    if (!msg || !msg.isSelf || !msg.msg_id) return;
    state.pendingWithdrawMsg = msg;
    el.withdrawError.textContent = "";
    el.btnConfirmWithdraw.disabled = false;
    el.btnCancelWithdraw.disabled = false;

    const previewText = msg.kind === "image"
        ? "[图片消息]"
        : (msg.text || "[空消息]");
    el.withdrawPreview.textContent = `消息 ID: ${msg.msg_id} · 内容：${previewText}`;
    el.withdrawModal.classList.add("show");
}

function closeWithdrawModal() {
    state.pendingWithdrawMsg = null;
    el.withdrawError.textContent = "";
    el.withdrawModal.classList.remove("show");
}

function parseMessageItem(raw) {
    const msgId = Number(raw?.msg_id || 0);
    const inner = safeJsonParse(raw?.content?.text, {});
    const body = safeJsonParse(inner?.content_body, {});
    const innerType = String(inner?.type ?? "");

    if (Number(raw?.user_id) === 0 || innerType === "106") {
        const recalledIds = Array.isArray(inner?.data?.msgids)
            ? inner.data.msgids.map(id => Number(id)).filter(Boolean)
            : [];
        return {
            msg_id: msgId,
            kind: "recall_cmd",
            recalledIds,
            create_time: Number(raw?.create_time || 0)
        };
    }

    if (innerType === "109") {
        const serviceInfo = inner?.data?.service_info || {};
        const recallTargetId = Number(serviceInfo?.recall_msgid || 0);
        const showContent =
            serviceInfo?.msg_conf?.show_content ||
            (serviceInfo?.user_from?.username
                ? `${serviceInfo.user_from.username}撤回了一条消息`
                : "有人撤回了一条消息");

        return {
            msg_id: msgId,
            msg_key: raw?.msg_key || "",
            msg_type: raw?.msg_type,
            user_id: Number(raw?.user_id || 0),
            kind: "system",
            text: showContent,
            recalledIds: recallTargetId ? [recallTargetId] : [],
            create_time: Number(raw?.create_time || 0)
        };
    }

    const senderId = Number(raw?.user_id || inner?.user_id || 0);
    const selfUk = String(state.user?.baidu_uk || "").trim();
    const msgUk = String(inner?.baidu_uk || "").trim();
    const selfUserId = Number(state.user?.user_id || 0);
    const selfTiebaUid = Number(state.user?.tieba_uid || 0);
    const isSelf = Boolean(
        (selfUk && msgUk && selfUk === msgUk) ||
        (senderId > 0 && ((selfUserId > 0 && senderId === selfUserId) || (selfTiebaUid > 0 && senderId === selfTiebaUid)))
    );

    const senderName =
        inner?.name ||
        inner?.user_name ||
        (isSelf
            ? (state.user?.nick_name_new || state.user?.nick_name_old || state.user?.user_name || `用户 ${senderId}`)
            : `用户 ${senderId}`);

    const avatarUrl = buildAvatarUrl(inner?.portrait || "");
    const contentType = String(inner?.content_type ?? "");

    let kind = "text";
    let text = "";
    let imageUrl = "";
    let fullImageUrl = "";

    if (contentType === "1" || Number(raw?.msg_type) === 1) {
        const thumb = body?.thumbnail || body?.img_thumbnail_url || "";
        const origin = body?.url || body?.img_url || "";
        imageUrl = thumb || origin || "";
        fullImageUrl = origin || thumb || "";
        if (imageUrl) {
            kind = "image";
        } else {
            kind = "other";
            text = "[图片消息]";
        }
    } else {
        text = (typeof raw?.text === "string" && raw.text.trim())
            ? raw.text
            : (typeof body?.text === "string" ? body.text : "");

        if (!text && contentType && contentType !== "0") {
            kind = "other";
            text = `[消息类型 ${contentType}]`;
        }
    }

    return {
        msg_id: msgId,
        msg_key: raw?.msg_key || "",
        msg_type: raw?.msg_type,
        user_id: senderId,
        isSelf,
        senderName,
        avatarUrl,
        kind,
        text,
        imageUrl,
        fullImageUrl,
        recalledIds: [],
        create_time: Number(raw?.create_time || 0)
    };
}

function extractRecalledIdSet(parsedList) {
    const set = new Set();
    for (const m of parsedList) {
        if (Array.isArray(m.recalledIds)) {
            m.recalledIds.forEach(id => {
                if (id) set.add(id);
            });
        }
    }
    return set;
}

function renderBubbleContent(msg) {
    if (msg.kind === "image" && msg.imageUrl) {
        const imgSrc = escapeAttr(msg.imageUrl);
        const fullSrc = escapeAttr(msg.fullImageUrl || msg.imageUrl);
        return `
            <img
                class="msg-image"
                src="${imgSrc}"
                data-full-src="${fullSrc}"
                alt="聊天图片"
                title="点击查看原图"
            />
        `;
    }
    return escapeHtml(msg.text || "[空消息]");
}

function renderMessages() {
    const latestMsg = state.messages.length ? state.messages[state.messages.length - 1] : null;
    syncRoomLatestPreview(state.selectedRoomId, latestMsg);

    if (!state.messages.length) {
        el.msgContainer.innerHTML = `<div class="empty">暂无聊天消息</div>`;
        el.btnJumpLatest.classList.remove("show", "has-new");
        return;
    }

    el.msgContainer.innerHTML = state.messages.map(msg => {
        if (msg.kind === "system") {
            const timeStr = escapeHtml(formatMsgTime(msg.create_time));
            return `
              <div class="msg-system" data-msg-id="${msg.msg_id}">
                ${escapeHtml(msg.text)}${timeStr ? ` · ${timeStr}` : ""}
              </div>
            `;
        }

        const sideClass = msg.isSelf ? "self" : "other";
        const timeStr = escapeHtml(formatMsgTime(msg.create_time));
        const senderStr = escapeHtml(msg.senderName);
        const initial = (msg.senderName || "?").slice(0, 1);
        const avatarHtml = msg.avatarUrl
            ? `<img class="msg-avatar" src="${escapeAttr(msg.avatarUrl)}" alt="${senderStr}" data-initial="${escapeAttr(initial)}" />`
            : `<div class="msg-avatar">${escapeHtml(initial)}</div>`;

        const withdrawBtnHtml = (msg.isSelf && msg.msg_id > 0)
            ? `<button class="btn-withdraw" type="button" data-withdraw-msg-id="${msg.msg_id}" title="撤回此消息">撤回</button>`
            : "";

        return `
          <div class="msg-row ${sideClass}" data-msg-id="${msg.msg_id}">
            ${avatarHtml}
            <div class="msg-content-wrap">
              <div class="msg-meta">
                <span class="msg-sender">${senderStr}</span>
                <span>${timeStr}</span>
                ${withdrawBtnHtml}
              </div>
              <div class="msg-bubble">${renderBubbleContent(msg)}</div>
            </div>
          </div>
        `;
    }).join("");

    el.msgContainer.querySelectorAll(".msg-avatar").forEach(img => {
        if (img.tagName !== "IMG") return;
        img.addEventListener("error", () => {
            img.replaceWith(createAvatarFallback("msg-avatar", img.dataset.initial || "?"));
        });
    });

    el.msgContainer.querySelectorAll(".msg-image").forEach(imgEl => {
        imgEl.addEventListener("error", () => {
            const span = document.createElement("span");
            span.className = "msg-fallback-text";
            span.textContent = "[图片加载失败]";
            imgEl.replaceWith(span);
        });
        imgEl.addEventListener("click", (e) => {
            e.stopPropagation();
            const fullUrl = imgEl.dataset.fullSrc || imgEl.src;
            openImageLightbox(fullUrl);
        });
    });

    el.msgContainer.querySelectorAll(".btn-withdraw").forEach(btn => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const targetId = Number(btn.dataset.withdrawMsgId);
            const targetMsg = state.messages.find(m => Number(m.msg_id) === targetId && m.isSelf);
            if (targetMsg) {
                openWithdrawModal(targetMsg);
            }
        });
    });

    updateJumpLatestButton();
}

function isNearBottom() {
    const { scrollTop, scrollHeight, clientHeight } = el.msgContainer;
    return scrollHeight - scrollTop - clientHeight < 80;
}

function updateJumpLatestButton() {
    if (!state.messages.length) {
        el.btnJumpLatest.classList.remove("show", "has-new");
        return;
    }
    const nearBottom = isNearBottom();
    if (nearBottom) {
        state.newMsgCount = 0;
        el.btnJumpLatest.classList.remove("show", "has-new");
    } else {
        el.btnJumpLatest.classList.add("show");
        if (state.newMsgCount > 0) {
            el.btnJumpLatest.textContent = `↓ 有 ${state.newMsgCount} 条新消息`;
            el.btnJumpLatest.classList.add("has-new");
        } else {
            el.btnJumpLatest.textContent = "↓ 回到最新消息";
            el.btnJumpLatest.classList.remove("has-new");
        }
    }
}

export function scrollToBottom(smooth = true) {
    el.msgContainer.scrollTo({
        top: el.msgContainer.scrollHeight,
        behavior: smooth ? "smooth" : "auto"
    });
    state.newMsgCount = 0;
    setTimeout(updateJumpLatestButton, smooth ? 250 : 20);
}

export async function fetchAndRenderMessages({ mode = "latest", count = PAGE_SIZE, smoothScroll = false } = {}) {
    const roomId = state.selectedRoomId;
    if (!roomId) return;

    if (mode === "history") {
        if (state.loadingHistory || state.noMoreHistory || !state.oldestMsgId) return;
        state.loadingHistory = true;
        el.btnLoadMoreHistory.disabled = true;
        el.historyStatus.textContent = "正在加载更早消息...";
    }

    try {
        const params = new URLSearchParams({
            chatroom_id: String(roomId),
            count: String(count)
        });
        if (mode === "history" && state.oldestMsgId) {
            params.set("msgid_end", String(state.oldestMsgId));
        }

        const rawList = await api.getChatroomMsgs(params);
        if (String(state.selectedRoomId) !== String(roomId)) return;

        const rawArr = Array.isArray(rawList) ? rawList : [];
        const maxRawId = rawArr.reduce((max, item) => Math.max(max, Number(item?.msg_id || 0)), 0);
        if (maxRawId > state.latestMsgId) {
            state.latestMsgId = maxRawId;
        }

        const allParsed = rawArr.map(parseMessageItem);
        const recalledIdSet = extractRecalledIdSet(allParsed);

        const visibleParsed = allParsed.filter(m => {
            if (m.kind === "recall_cmd") return false;
            if (m.msg_id && recalledIdSet.has(m.msg_id)) return false;
            return m.msg_id > 0 || m.text || m.imageUrl;
        });

        visibleParsed.sort((a, b) => {
            if (a.msg_id && b.msg_id && a.msg_id !== b.msg_id) {
                return a.msg_id - b.msg_id;
            }
            return a.create_time - b.create_time;
        });

        if (mode === "latest") {
            state.messages = visibleParsed;
            state.newMsgCount = 0;
            state.noMoreHistory = visibleParsed.length === 0;
            const validIds = visibleParsed.map(m => m.msg_id).filter(Boolean);
            state.oldestMsgId = validIds.length ? Math.min(...validIds) : null;

            renderMessages();
            scrollToBottom(smoothScroll);
            el.historyStatus.textContent = state.noMoreHistory ? "已无更多历史消息" : "";
            el.btnLoadMoreHistory.disabled = state.noMoreHistory;
        } else if (mode === "append") {
            const nearBottom = isNearBottom();
            const prevScrollTop = el.msgContainer.scrollTop;

            const existingIds = new Set(state.messages.map(m => m.msg_id));
            const newUnique = visibleParsed.filter(m => !existingIds.has(m.msg_id));
            const keptMessages = state.messages.filter(m => !recalledIdSet.has(m.msg_id));
            const removedAny = keptMessages.length !== state.messages.length;

            if (newUnique.length === 0 && !removedAny) return;

            state.messages = [...keptMessages, ...newUnique].sort((a, b) => {
                if (a.msg_id && b.msg_id && a.msg_id !== b.msg_id) {
                    return a.msg_id - b.msg_id;
                }
                return a.create_time - b.create_time;
            });

            const allIds = state.messages.map(m => m.msg_id).filter(Boolean);
            state.oldestMsgId = allIds.length ? Math.min(...allIds) : state.oldestMsgId;

            if (nearBottom) {
                state.newMsgCount = 0;
                renderMessages();
                scrollToBottom(true);
            } else {
                state.newMsgCount += newUnique.length;
                renderMessages();
                el.msgContainer.scrollTop = prevScrollTop;
            }
        } else {
            const existingIds = new Set(state.messages.map(m => m.msg_id));
            const olderUnique = visibleParsed.filter(m => !existingIds.has(m.msg_id));

            if (olderUnique.length === 0) {
                state.noMoreHistory = true;
                el.historyStatus.textContent = "已到最早消息";
                el.btnLoadMoreHistory.disabled = true;
            } else {
                const prevScrollHeight = el.msgContainer.scrollHeight;
                const prevScrollTop = el.msgContainer.scrollTop;

                state.messages = [...olderUnique, ...state.messages];
                const allIds = state.messages.map(m => m.msg_id).filter(Boolean);
                state.oldestMsgId = allIds.length ? Math.min(...allIds) : state.oldestMsgId;

                renderMessages();
                el.msgContainer.scrollTop = el.msgContainer.scrollHeight - prevScrollHeight + prevScrollTop;
                el.historyStatus.textContent = `已加载 ${olderUnique.length} 条更早消息`;
                el.btnLoadMoreHistory.disabled = false;
            }
        }
    } catch (err) {
        if (mode === "latest") {
            el.msgContainer.innerHTML = `<div class="empty error-text">加载消息失败：${escapeHtml(err.message)}</div>`;
        } else if (mode === "history") {
            el.historyStatus.textContent = `加载失败：${err.message}`;
            el.btnLoadMoreHistory.disabled = false;
        }
    } finally {
        if (mode === "history") {
            state.loadingHistory = false;
        }
    }
}

export async function pollLatestMessage() {
    const roomId = state.selectedRoomId;
    if (!roomId || !state.autoRefreshEnabled || state.pollingInFlight) return;
    state.pollingInFlight = true;

    try {
        const params = new URLSearchParams({
            chatroom_id: String(roomId),
            count: "-1"
        });
        const rawList = await api.getChatroomMsgs(params);
        if (String(state.selectedRoomId) !== String(roomId)) return;

        const list = Array.isArray(rawList) ? rawList : [];
        const maxMsgId = list.reduce((max, item) => Math.max(max, Number(item?.msg_id || 0)), 0);

        if (maxMsgId > 0 && maxMsgId !== state.latestMsgId) {
            await fetchAndRenderMessages({ mode: "append", count: REFRESH_FETCH_COUNT });
        }
    } catch (_) {
        // 静默忽略单次轮询波动
    } finally {
        state.pollingInFlight = false;
    }
}

export async function enterChatroom(roomId, roomName, forumName, groupName = "") {
    if (!roomId) return;

    stopAutoRefresh();
    setChatInputEnabled(true);

    const displayForum = forumName || state.selectedFname || "";
    const baseTitle = displayForum ? `${displayForum}吧 - ${roomName}` : roomName;
    el.chatTitle.textContent = groupName ? `${baseTitle} [${groupName}]` : baseTitle;

    state.messages = [];
    state.oldestMsgId = null;
    state.latestMsgId = 0;
    state.newMsgCount = 0;
    state.noMoreHistory = false;
    state.loadingHistory = false;

    el.historyBar.style.display = "block";
    el.btnLoadMoreHistory.disabled = false;
    el.historyStatus.textContent = "";
    el.btnJumpLatest.classList.remove("show", "has-new");
    el.msgContainer.innerHTML = `<div class="empty">正在加入聊天室并加载消息...</div>`;

    await joinChatroomIfFirstTime(roomId);
    if (String(state.selectedRoomId) !== String(roomId)) return;

    await fetchAndRenderMessages({ mode: "latest" });
    startAutoRefresh();
}

async function handleConfirmWithdraw() {
    const msg = state.pendingWithdrawMsg;
    if (!msg || !state.selectedRoomId || state.withdrawingMsg) return;

    if (!msg.isSelf) {
        el.withdrawError.textContent = "只能撤回自己的消息";
        return;
    }

    state.withdrawingMsg = true;
    el.btnConfirmWithdraw.disabled = true;
    el.btnCancelWithdraw.disabled = true;
    el.withdrawError.textContent = "正在撤回消息...";

    try {
        const fid = await resolveCurrentFid(state.selectedRoomId);
        const ok = await api.withdrawChatroomMsg({
            fid: Number(fid),
            chatroom_id: Number(state.selectedRoomId),
            msg_id: Number(msg.msg_id),
            msg_key: String(msg.msg_key || "")
        });

        if (ok === false) {
            throw new Error("撤回失败");
        }

        closeWithdrawModal();
        setFooterTip("消息已撤回，正在刷新最新消息...", "success");
        await fetchAndRenderMessages({ mode: "latest", smoothScroll: true });
        setFooterTip("", "success");
    } catch (err) {
        el.withdrawError.textContent = `撤回失败：${err.message || "请稍后重试"}`;
        el.btnConfirmWithdraw.disabled = false;
        el.btnCancelWithdraw.disabled = false;
    } finally {
        state.withdrawingMsg = false;
    }
}

export function initChat() {
    el.autoRefreshToggle.addEventListener("change", (e) => {
        state.autoRefreshEnabled = e.target.checked;
        if (state.autoRefreshEnabled) {
            startAutoRefresh();
        } else {
            stopAutoRefresh();
        }
    });

    el.btnReloadMsgs.addEventListener("click", () => {
        if (state.selectedRoomId) {
            fetchAndRenderMessages({ mode: "latest" });
        }
    });

    el.btnLoadMoreHistory.addEventListener("click", () => {
        fetchAndRenderMessages({ mode: "history" });
    });

    el.btnJumpLatest.addEventListener("click", () => {
        scrollToBottom(true);
    });

    el.msgContainer.addEventListener("scroll", () => {
        updateJumpLatestButton();
        if (
            state.selectedRoomId &&
            !state.loadingHistory &&
            !state.noMoreHistory &&
            el.msgContainer.scrollTop <= 36
        ) {
            fetchAndRenderMessages({ mode: "history" });
        }
    });

    el.btnCancelWithdraw.addEventListener("click", () => {
        if (!state.withdrawingMsg) closeWithdrawModal();
    });

    el.btnConfirmWithdraw.addEventListener("click", handleConfirmWithdraw);

    el.withdrawModal.addEventListener("click", (e) => {
        if (e.target === el.withdrawModal && !state.withdrawingMsg) {
            closeWithdrawModal();
        }
    });
}