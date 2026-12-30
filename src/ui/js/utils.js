export function safeJsonParse(str, fallback = {}) {
    if (typeof str !== "string" || !str.trim()) return fallback;
    try {
        return JSON.parse(str);
    } catch (_) {
        return fallback;
    }
}

export function buildAvatarUrl(portrait) {
    if (!portrait) return "";
    const cleanPortrait = String(portrait).split("?")[0].trim();
    return cleanPortrait
        ? `https://himg.bdimg.com/sys/portrait/item/${cleanPortrait}`
        : "";
}

export function buildHomeUrl(portrait) {
    if (!portrait) return "";
    const cleanPortrait = String(portrait).split("?")[0].trim();
    return cleanPortrait
        ? `https://tieba.baidu.com/home/main?id=${cleanPortrait}`
        : "";
}

export function formatMsgTime(unixSec) {
    if (!unixSec) return "";
    const d = new Date(unixSec * 1000);
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    const timeStr = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    const sameDay =
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate();

    if (sameDay) return timeStr;
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${timeStr}`;
}

export function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

export function escapeAttr(str) {
    return String(str ?? "").replace(/"/g, "&quot;");
}

export function createAvatarFallback(className, text) {
    const div = document.createElement("div");
    div.className = className;
    div.textContent = text;
    return div;
}