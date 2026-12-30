import { el } from "./config.js";
import { state } from "./state.js";
import { api } from "./api.js";
import { resolveCurrentFid } from "./chatrooms.js";

let onMessageSentHandler = null;

export function setOnMessageSent(handler) {
    onMessageSentHandler = handler;
}

export function setFooterTip(text = "", type = "") {
    el.chatFooterTip.textContent = text;
    el.chatFooterTip.className = "footer-tip" + (type ? ` ${type}` : "");
}

export function clearStagedImage() {
    state.stagedImage = null;
    el.imageFileInput.value = "";
    el.stagedThumb.src = "";
    el.stagedImageName.textContent = "已选择图片";
    el.stagedImageBar.classList.remove("show");
    syncComposerState();
}

export function syncComposerState() {
    const hasRoom = Boolean(state.selectedRoomId);
    const busy = Boolean(state.sendingMsg);
    const hasStagedImg = Boolean(state.stagedImage);

    el.btnPickImage.disabled = !hasRoom || busy;
    el.btnClearStagedImage.disabled = busy;
    el.btnSendMsg.disabled = !hasRoom || busy;
    el.msgInput.disabled = !hasRoom || busy || hasStagedImg;

    if (!hasRoom) {
        el.msgInput.placeholder = "选择频道后输入消息...";
    } else if (hasStagedImg) {
        el.msgInput.value = "";
        el.msgInput.placeholder = "已选择图片，发送图片时不能发送文字";
    } else {
        el.msgInput.placeholder = `在「${state.selectedRoomName || "频道"}」中输入消息...`;
    }
}

export function setChatInputEnabled(enabled) {
    el.btnReloadMsgs.disabled = !enabled;
    el.autoRefreshToggle.disabled = !enabled;
    if (!enabled) {
        clearStagedImage();
        setFooterTip("");
    }
    syncComposerState();
}

function readImageFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("读取图片文件失败"));
        reader.onload = () => {
            const dataUrl = String(reader.result || "");
            const mimeMatch = dataUrl.match(/^data:image\/([a-zA-Z0-9.+-]+);base64,/);
            const extFromName = (file.name.split(".").pop() || "").toLowerCase();
            const rawFormat = (mimeMatch ? mimeMatch[1] : extFromName || "jpg").toLowerCase();
            const imgFormat = rawFormat === "jpeg" ? "jpg" : rawFormat;

            const img = new Image();
            img.onerror = () => reject(new Error("无法解析图片尺寸"));
            img.onload = () => {
                resolve({
                    fileName: file.name,
                    imgFormat,
                    imgWidth: Number(img.naturalWidth || img.width || 0),
                    imgHeight: Number(img.naturalHeight || img.height || 0),
                    base64Data: dataUrl,
                    dataUrl
                });
            };
            img.src = dataUrl;
        };
        reader.readAsDataURL(file);
    });
}

async function handleImageFileSelected(file) {
    if (!file || !state.selectedRoomId) return;
    if (!file.type.startsWith("image/")) {
        setFooterTip("请选择图片文件。", "error");
        el.imageFileInput.value = "";
        return;
    }

    try {
        const parsed = await readImageFile(file);
        state.stagedImage = parsed;
        el.msgInput.value = "";
        el.stagedThumb.src = parsed.dataUrl;
        el.stagedImageName.textContent = parsed.fileName;
        el.stagedImageMeta.textContent = `${parsed.imgFormat.toUpperCase()} · ${parsed.imgWidth}×${parsed.imgHeight} · 发送图片时不能发送文字`;
        el.stagedImageBar.classList.add("show");
        setFooterTip("已选择图片，点击“发送”上传并发送。", "success");
        syncComposerState();
    } catch (err) {
        clearStagedImage();
        setFooterTip(`图片读取失败：${err.message || "请换一张图片"}`, "error");
    }
}

export async function handleSendMessage() {
    if (!state.selectedRoomId || state.sendingMsg) return;

    const hasStagedImage = Boolean(state.stagedImage);
    const text = hasStagedImage ? "" : el.msgInput.value.trim();

    if (!hasStagedImage && !text) {
        setFooterTip("请输入要发送的消息内容，或选择要发送的图片。", "error");
        return;
    }

    state.sendingMsg = true;
    syncComposerState();

    try {
        const fid = await resolveCurrentFid(state.selectedRoomId);

        if (hasStagedImage) {
            const staged = state.stagedImage;
            setFooterTip("正在上传图片...");

            const uploadRes = await api.uploadChatroomImage({
                chatroom_id: Number(state.selectedRoomId),
                img_format: staged.imgFormat,
                img_width: Number(staged.imgWidth),
                img_height: Number(staged.imgHeight),
                img_data: staged.base64Data
            });

            const imgUrl = uploadRes?.img_url || uploadRes?.url || "";
            const thumbnailUrl = uploadRes?.img_thumbnail_url || uploadRes?.thumbnail_url || imgUrl;
            if (!imgUrl) {
                throw new Error("上传图片未返回有效图片地址");
            }

            setFooterTip("图片已上传，正在发送图片消息...");
            const ok = await api.sendChatroomMsg({
                fid: Number(fid),
                chatroom_id: Number(state.selectedRoomId),
                msg_type: 1,
                text: "",
                img_url: imgUrl,
                thumbnail_url: thumbnailUrl,
                img_width: Number(staged.imgWidth),
                img_height: Number(staged.imgHeight)
            });

            if (ok === false) {
                throw new Error("发送图片消息失败");
            }

            clearStagedImage();
            setFooterTip("图片发送成功，正在刷新最新消息...", "success");
        } else {
            setFooterTip("正在发送文字消息...");
            const ok = await api.sendChatroomMsg({
                fid: Number(fid),
                chatroom_id: Number(state.selectedRoomId),
                msg_type: 0,
                text
            });

            if (ok === false) {
                throw new Error("发送失败");
            }

            el.msgInput.value = "";
            setFooterTip("发送成功，正在刷新最新消息...", "success");
        }

        if (typeof onMessageSentHandler === "function") {
            await onMessageSentHandler();
        }
        setFooterTip("", "success");
    } catch (err) {
        setFooterTip(`发送失败：${err.message || "请稍后重试"}`, "error");
    } finally {
        state.sendingMsg = false;
        syncComposerState();
        if (!el.msgInput.disabled) {
            el.msgInput.focus();
        }
    }
}

export function initComposer() {
    el.btnPickImage.addEventListener("click", () => {
        if (!state.selectedRoomId || state.sendingMsg) return;
        el.imageFileInput.click();
    });

    el.imageFileInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) {
            handleImageFileSelected(file);
        }
    });

    el.btnClearStagedImage.addEventListener("click", () => {
        if (!state.sendingMsg) {
            clearStagedImage();
            setFooterTip("已移除待发送图片，可恢复发送文字。");
        }
    });

    el.msgInput.addEventListener("input", () => {
        if (state.stagedImage && el.msgInput.value.trim()) {
            el.msgInput.value = "";
            setFooterTip("发送图片时不能发送文字，请先移除图片或直接发送图片。", "error");
        }
    });

    el.btnSendMsg.addEventListener("click", handleSendMessage);
    el.msgInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") handleSendMessage();
    });
}