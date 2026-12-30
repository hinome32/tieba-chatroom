import { el } from "./config.js";
import { state } from "./state.js";
import { api } from "./api.js";
import { escapeHtml, escapeAttr } from "./utils.js";

let onForumSelectHandler = null;

export function setOnForumSelect(handler) {
    onForumSelectHandler = handler;
}

export function resetForumsPanel(placeholderText = "请先输入并核对 BDUSS") {
    state.mode = "follows";
    el.btnBackFollows.style.display = "none";
    el.forumListTitle.textContent = "已关注的贴吧";
    el.forumContainer.innerHTML = `<div class="empty">${escapeHtml(placeholderText)}</div>`;
}

export function getForumLvClass(level) {
    const lv = Number(level);
    if (!Number.isFinite(lv) || lv <= 0) return "";
    if (lv <= 3) return "lv-green";
    if (lv <= 9) return "lv-blue";
    if (lv <= 15) return "lv-gold";
    if (lv <= 18) return "lv-yellow";
    return "";
}

export function renderForumCards(list, sourceType) {
    if (!Array.isArray(list) || list.length === 0) {
        el.forumContainer.innerHTML = `<div class="empty">暂无贴吧数据</div>`;
        return;
    }

    el.forumContainer.innerHTML = list.map(item => {
        const fid = item.fid ?? 0;
        const fname = escapeHtml(item.fname || "");
        const avatar = escapeAttr(item.avatar || "");
        const isActive = Number(state.selectedFid) === Number(fid);

        const extraTags = sourceType === "follow"
            ? `
            <span class="tag ${item.is_signed ? "signed" : ""}">${item.is_signed ? "已签到" : "未签到"}</span>
            <span class="tag ${getForumLvClass(item.level)}">Lv.${escapeHtml(item.level ?? "-")}</span>
            <span class="tag">今日发贴 ${item.today_thread_num ?? 0}</span>
          `
            : `
            ${item.is_official ? `<span class="tag signed">官方</span>` : ""}
          `;

        const iconFlame = `<svg class="stat-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1.5 2.8 0 5.2-1.5 6.8C8.8 11.6 8 13.3 8 15a4 4 0 0 0 8 0c0-1.6-.7-3-1.8-4.2 1.8.4 3.8 2.1 3.8 4.7a6 6 0 0 1-12 0c0-3.2 2.2-5.5 4-7.5 1.1-1.2 1.8-2.8 2-5z"/></svg>`;
        const iconUsers = `<svg class="stat-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;

        const statsHtml = `
            <div class="forum-stats">
              ${sourceType === "follow" ? `
              <span class="stat-item stat-flame" title="热度">${iconFlame}${item.hot_num ?? 0}</span>` : ""}
              <span class="stat-item stat-users" title="关注">${iconUsers}${item.member_count ?? 0}</span>
            </div>
        `;

        return `
          <div class="forum-card ${isActive ? "active" : ""}" data-fid="${fid}" data-fname="${fname}">
            <div class="forum-top">
              <img class="avatar" src="${avatar}" alt="${fname}" />
              <div class="forum-info">
                <div class="forum-name-row">
                  <div class="forum-name">${fname}</div>
                  ${statsHtml}
                </div>
                <div class="forum-sub">FID: ${fid}</div>
              </div>
            </div>
            <div class="forum-meta">${extraTags}</div>
          </div>
        `;
    }).join("");

    el.forumContainer.querySelectorAll(".avatar").forEach(img => {
        img.addEventListener("error", () => {
            img.style.display = "none";
        });
    });

    el.forumContainer.querySelectorAll(".forum-card").forEach(card => {
        card.addEventListener("click", () => {
            const fid = Number(card.dataset.fid);
            const fname = card.dataset.fname || "";
            state.selectedFid = fid;
            state.selectedFname = fname;

            el.forumContainer.querySelectorAll(".forum-card").forEach(c => c.classList.remove("active"));
            card.classList.add("active");

            if (typeof onForumSelectHandler === "function") {
                onForumSelectHandler(fid, fname);
            }
        });
    });
}

export async function loadFollowForums() {
    state.mode = "follows";
    el.btnBackFollows.style.display = "none";
    el.forumListTitle.textContent = "已关注的贴吧";
    el.forumContainer.innerHTML = `<div class="empty">正在加载已关注贴吧...</div>`;

    try {
        const forums = await api.getFollowForums();
        const list = Array.isArray(forums) ? forums : [];
        el.forumListTitle.textContent = `已关注的贴吧（${list.length}）`;
        renderForumCards(list, "follow");
    } catch (err) {
        el.forumContainer.innerHTML = `<div class="empty error-text">加载关注贴吧失败：${escapeHtml(err.message)}</div>`;
    }
}

export async function searchForums() {
    const word = el.searchInput.value.trim();
    if (!word) {
        el.searchInput.focus();
        el.forumContainer.innerHTML = `<div class="empty">请先输入搜索关键词</div>`;
        return;
    }

    state.mode = "search";
    el.btnBackFollows.style.display = "inline-block";
    el.forumListTitle.textContent = `搜索结果：“${word}”`;
    el.forumContainer.innerHTML = `<div class="empty">正在搜索贴吧...</div>`;

    try {
        const list = await api.searchForums(word);
        renderForumCards(list || [], "search");
    } catch (err) {
        el.forumContainer.innerHTML = `<div class="empty error-text">搜索失败：${escapeHtml(err.message)}</div>`;
    }
}

export function initForums() {
    el.btnRefreshFollows.addEventListener("click", loadFollowForums);
    el.btnBackFollows.addEventListener("click", () => {
        el.searchInput.value = "";
        loadFollowForums();
    });
    el.btnSearch.addEventListener("click", searchForums);
    el.searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") searchForums();
    });
}