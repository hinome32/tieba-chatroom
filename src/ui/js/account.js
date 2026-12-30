import { el } from "./config.js";
import { state, resetAccountSessionState } from "./state.js";
import { api } from "./api.js";
import { buildAvatarUrl, buildHomeUrl, escapeHtml, escapeAttr, createAvatarFallback } from "./utils.js";
import { loadFollowForums, resetForumsPanel } from "./forums.js";
import { resetChatroomsPanel } from "./chatrooms.js";
import { resetChatPanel } from "./chat.js";
import { syncThemeFromUiConfig } from "./theme.js";

function getDisplayName(user) {
    if (!user) return "未命名账号";
    return user.nick_name_new || user.nick_name_old || user.user_name || `用户 ${user.user_id || ""}`;
}

function getAccountUserId(user) {
    return Number(user?.user_id || 0);
}

function syncBdussSubmitButton() {
    const hasInput = Boolean(el.bdussInput.value.trim());
    const isBusy = Boolean(state.verifyingBduss);
    el.btnConfirmBduss.disabled = !hasInput || isBusy;
}

async function persistUiConfig() {
    const saved = await api.setUiConfig({
        theme_list: state.uiConfig.theme_list || [],
        bduss_list: state.uiConfig.bduss_list || []
    });
    if (saved && typeof saved === "object") {
        state.uiConfig = {
            theme_list: Array.isArray(saved.theme_list) ? saved.theme_list : state.uiConfig.theme_list,
            bduss_list: Array.isArray(saved.bduss_list) ? saved.bduss_list : state.uiConfig.bduss_list
        };
    }
}

export async function loadInitialUiConfig() {
    try {
        const cfg = await api.getUiConfig();
        if (cfg && typeof cfg === "object") {
            state.uiConfig = {
                theme_list: Array.isArray(cfg.theme_list) && cfg.theme_list.length
                    ? cfg.theme_list
                    : state.uiConfig.theme_list,
                bduss_list: Array.isArray(cfg.bduss_list) ? cfg.bduss_list : []
            };
        }
    } catch (_) {
        // 使用默认 uiConfig
    }
    syncThemeFromUiConfig();
}

async function upsertAccountInUiConfig(user, bduss = "") {
    const userId = getAccountUserId(user);
    if (!userId) return;

    const list = Array.isArray(state.uiConfig.bduss_list) ? [...state.uiConfig.bduss_list] : [];
    const existing = list.find(item => Number(item.user_id) === userId);
    const resolvedBduss = bduss || existing?.bduss || "";

    const nextRecord = {
        user_id: userId,
        tieba_uid: Number(user?.tieba_uid || existing?.tieba_uid || 0),
        user_name: getDisplayName(user),
        portrait: user?.portrait || existing?.portrait || "",
        bduss: resolvedBduss,
        active: true
    };

    const nextList = list
        .filter(item => Number(item.user_id) !== userId)
        .map(item => ({ ...item, active: false }));

    nextList.unshift(nextRecord);
    state.uiConfig.bduss_list = nextList;
    state.activeAccountId = String(userId);
    await persistUiConfig();
}

function clearAllAccountsState() {
    resetAccountSessionState();
    state.activeAccountId = "";
    el.searchInput.value = "";
    setVerifiedUI(false, null);
    resetForumsPanel("请先输入并核对 BDUSS");
    resetChatroomsPanel();
    resetChatPanel();
}

async function removeAccountFromUiConfig(userId) {
    const targetId = Number(userId);
    const list = Array.isArray(state.uiConfig.bduss_list) ? state.uiConfig.bduss_list : [];
    const targetAccount = list.find(item => Number(item.user_id) === targetId);
    const currentUserId = Number(state.user?.user_id || 0);
    const isCurrentAccount = state.verified && targetId === currentUserId;

    // 当前账号只有当它是最后一个账号时才允许移除；移除时清空所有账号信息
    if (isCurrentAccount) {
        if (list.length > 1) {
            el.modalError.textContent = "请先移除其他账号，当前账号只能最后移除";
            return;
        }
        if (targetAccount?.bduss) {
            await api.removeBduss(targetAccount.bduss);
        }
        state.uiConfig.bduss_list = [];
        await persistUiConfig();
        el.modalError.textContent = "";
        clearAllAccountsState();
        renderAccountManagerList();
        renderAccountSwitcherList();
        return;
    }

    if (targetAccount?.bduss) {
        await api.removeBduss(targetAccount.bduss);
    }

    state.uiConfig.bduss_list = list.filter(item => Number(item.user_id) !== targetId);
    el.modalError.textContent = "";
    await persistUiConfig();
    renderAccountManagerList();
    renderAccountSwitcherList();
}

function renderAccountSwitcherList() {
    const list = Array.isArray(state.uiConfig.bduss_list) ? state.uiConfig.bduss_list : [];
    if (!state.verified || !list.length) {
        el.accountSwitcherWrap.style.display = "none";
        el.accountSwitcherDropdown.classList.remove("show");
        el.accountSwitcherList.innerHTML = "";
        return;
    }

    el.accountSwitcherWrap.style.display = "inline-flex";
    const currentUserId = Number(state.user?.user_id || 0);

    el.accountSwitcherList.innerHTML = list.map(acc => {
        const displayName = acc.user_name || `用户 ${acc.user_id}`;
        const initial = displayName.slice(0, 1);
        const avatarUrl = buildAvatarUrl(acc.portrait || "");
        const isCurrent = Number(acc.user_id) === currentUserId;
        const hasBduss = Boolean(acc.bduss);

        const avatarHtml = avatarUrl
            ? `<img class="user-avatar-sm" src="${escapeAttr(avatarUrl)}" alt="${escapeAttr(displayName)}" data-initial="${escapeAttr(initial)}" />`
            : `<div class="user-avatar-sm">${escapeHtml(initial)}</div>`;

        return `
          <button
            class="switcher-account-item ${isCurrent ? "active" : ""}"
            type="button"
            data-user-id="${escapeAttr(acc.user_id)}"
            ${isCurrent || !hasBduss ? "disabled" : ""}
          >
            <div class="switcher-account-left">
              ${avatarHtml}
              <div class="switcher-account-info">
                <div class="switcher-account-name">${escapeHtml(displayName)}</div>
                <div class="switcher-account-sub">ID ${escapeHtml(acc.tieba_uid || acc.user_id)}${hasBduss ? "" : " · 未保存BDUSS"}</div>
              </div>
            </div>
            ${isCurrent ? `<span class="account-badge">当前</span>` : ""}
          </button>
        `;
    }).join("");

    el.accountSwitcherList.querySelectorAll(".user-avatar-sm").forEach(img => {
        if (img.tagName !== "IMG") return;
        img.addEventListener("error", () => {
            img.replaceWith(createAvatarFallback("user-avatar-sm", img.dataset.initial || "?"));
        });
    });

    el.accountSwitcherList.querySelectorAll(".switcher-account-item").forEach(btn => {
        btn.addEventListener("click", () => {
            const targetId = Number(btn.dataset.userId);
            const target = list.find(item => Number(item.user_id) === targetId);
            if (!target || Number(target.user_id) === currentUserId || !target.bduss) return;
            closeAccountSwitcher();
            openSwitchAccountModal(target);
        });
    });
}

function closeAccountSwitcher() {
    el.accountSwitcherDropdown.classList.remove("show");
}

function openSwitchAccountModal(targetAccount) {
    state.pendingSwitchAccount = targetAccount;
    const displayName = targetAccount.user_name || `用户 ${targetAccount.user_id}`;
    const initial = displayName.slice(0, 1);
    const avatarUrl = buildAvatarUrl(targetAccount.portrait || "");
    const uidText = targetAccount.tieba_uid || targetAccount.user_id || "-";

    el.switchAccountDesc.textContent = `确定要切换到账号「${displayName}」吗？`;

    const avatarHtml = avatarUrl
        ? `<img class="user-avatar-sm" src="${escapeAttr(avatarUrl)}" alt="${escapeAttr(displayName)}" data-initial="${escapeAttr(initial)}" />`
        : `<div class="user-avatar-sm">${escapeHtml(initial)}</div>`;

    el.switchAccountPreview.innerHTML = `
        <div class="switcher-account-item" role="group">
            <div class="switcher-account-left">
                ${avatarHtml}
                <div class="switcher-account-info">
                    <div class="switcher-account-name">${escapeHtml(displayName)}</div>
                    <div class="switcher-account-sub">ID ${escapeHtml(uidText)}</div>
                </div>
            </div>
        </div>
    `;

    el.switchAccountPreview.querySelectorAll(".user-avatar-sm").forEach(img => {
        if (img.tagName !== "IMG") return;
        img.addEventListener("error", () => {
            img.replaceWith(createAvatarFallback("user-avatar-sm", img.dataset.initial || "?"));
        });
    });

    el.switchAccountError.textContent = "";
    el.btnConfirmSwitchAccount.disabled = false;
    el.btnCancelSwitchAccount.disabled = false;
    el.switchAccountModal.classList.add("show");
}

export function closeSwitchAccountModal() {
    state.pendingSwitchAccount = null;
    el.switchAccountError.textContent = "";
    el.switchAccountModal.classList.remove("show");
}

// 账号管理弹窗内的列表：当前账号只能最后移除，且移除时清空所有账号信息
function renderAccountManagerList() {
    const list = Array.isArray(state.uiConfig.bduss_list) ? state.uiConfig.bduss_list : [];
    if (!list.length) {
        el.accountManagerSection.style.display = "none";
        el.accountListContainer.innerHTML = "";
        return;
    }

    const currentUserId = Number(state.user?.user_id || 0);
    el.accountManagerSection.style.display = "block";
    el.accountListContainer.innerHTML = list.map(acc => {
        const displayName = acc.user_name || `用户 ${acc.user_id}`;
        const initial = displayName.slice(0, 1);
        const avatarUrl = buildAvatarUrl(acc.portrait || "");
        const isCurrent = state.verified && Number(acc.user_id) === currentUserId;
        const hasBduss = Boolean(acc.bduss);
        const canRemoveCurrent = !isCurrent || list.length === 1;
        const removeTitle = !canRemoveCurrent
            ? "当前账号只能最后移除（请先移除其他账号）"
            : (isCurrent ? "移除当前账号并清空所有账号信息" : "移除已保存账号");

        const avatarHtml = avatarUrl
            ? `<img class="user-avatar-sm" src="${escapeAttr(avatarUrl)}" alt="${escapeAttr(displayName)}" data-initial="${escapeAttr(initial)}" />`
            : `<div class="user-avatar-sm">${escapeHtml(initial)}</div>`;

        return `
          <div class="account-item ${isCurrent ? "active" : ""}" data-user-id="${escapeAttr(acc.user_id)}">
            <div class="account-meta">
              ${avatarHtml}
              <div class="account-info">
                <div class="account-name-row">
                  <span class="account-name">${escapeHtml(displayName)}</span>
                  ${isCurrent ? `<span class="account-badge">当前</span>` : ""}
                </div>
                <div class="account-sub">ID ${escapeHtml(acc.tieba_uid || acc.user_id)}${hasBduss ? "" : " · 未保存 BDUSS"}</div>
              </div>
            </div>
            <div class="account-actions">
              <button
                class="secondary btn-sm btn-remove-account"
                type="button"
                data-user-id="${escapeAttr(acc.user_id)}"
                title="${escapeAttr(removeTitle)}"
                ${canRemoveCurrent ? "" : "disabled"}
              >移除</button>
            </div>
          </div>
        `;
    }).join("");

    el.accountListContainer.querySelectorAll(".user-avatar-sm").forEach(img => {
        if (img.tagName !== "IMG") return;
        img.addEventListener("error", () => {
            img.replaceWith(createAvatarFallback("user-avatar-sm", img.dataset.initial || "?"));
        });
    });

    el.accountListContainer.querySelectorAll(".btn-remove-account").forEach(btn => {
        btn.addEventListener("click", async () => {
            await removeAccountFromUiConfig(btn.dataset.userId);
        });
    });
}

export function setVerifiedUI(ok, user = null) {
    state.verified = ok;
    state.user = ok ? user : null;
    el.btnRefreshFollows.disabled = !ok;
    el.btnSearch.disabled = !ok;
    el.authStatus.textContent = ok ? "BDUSS 已核对" : "未核对 BDUSS";
    el.authStatus.classList.toggle("ok", ok);

    if (ok && user) {
        const displayName = getDisplayName(user);
        const initial = displayName.slice(0, 1);
        const avatarUrl = buildAvatarUrl(user.portrait || "");
        const homeUrl = buildHomeUrl(user.portrait || "");
        const safeName = escapeHtml(displayName);
        const safeSign = escapeHtml((user.sign || "这个人很懒，什么都没写").replace(/\n/g, " "));
        const safeIp = escapeHtml(user.ip || "未知");
        const safeUid = escapeHtml(user.tieba_uid ?? user.user_id ?? "-");

        const lvHtml = user.glevel !== undefined && user.glevel !== null && user.glevel !== ""
            ? `<span class="profile-lv-badge">Lv.${escapeHtml(user.glevel)}</span>`
            : "";
        const likeCount = user.agree_num ?? 0;
        const followCount = user.follow_num ?? 0;
        const fanCount = user.fan_num ?? 0;
        const ageText = user.age !== undefined && user.age !== null && user.age !== ""
            ? `${escapeHtml(user.age)}年`
            : "-";

        const genderVal = Number(user.gender ?? 0);
        const genderHtml = genderVal === 2
            ? `
            <span class="profile-gender female" title="女">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="9" r="6" />
                    <path d="M12 15v6M9 18.5h6" />
                </svg>
            </span>`
            : genderVal === 1
                ? `
            <span class="profile-gender male" title="男">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="10" cy="14" r="6" />
                    <path d="M14.5 9.5L20 4M15 4h5v5" />
                </svg>
            </span>`
                : `<span class="profile-gender" title="未知">未知</span>`;

        const avatarSmHtml = avatarUrl
            ? `<img class="user-avatar-sm" src="${escapeAttr(avatarUrl)}" alt="${safeName}" data-initial="${escapeAttr(initial)}" />`
            : `<div class="user-avatar-sm">${escapeHtml(initial)}</div>`;

        const avatarLgHtml = avatarUrl
            ? `<img class="profile-avatar-lg" src="${escapeAttr(avatarUrl)}" alt="${safeName}" data-initial="${escapeAttr(initial)}" />`
            : `<div class="profile-avatar-lg">${escapeHtml(initial)}</div>`;

        const nameLinkHtml = homeUrl
            ? `<a class="profile-name-link" href="${escapeAttr(homeUrl)}" target="_blank" rel="noopener"><span class="profile-name">${safeName}</span></a>`
            : `<span class="profile-name">${safeName}</span>`;

        el.userInfo.innerHTML = `
            ${avatarSmHtml}
            <span class="user-name-text">${safeName}</span>
            <div class="user-profile-card">
                <div class="profile-top">
                    ${avatarLgHtml}
                    <div class="profile-top-right">
                        <div class="profile-name-row">
                            ${nameLinkHtml}
                            ${lvHtml}
                        </div>
                        <div class="profile-stats-row">
                            <span>获赞 ${escapeHtml(likeCount)}</span>
                            <span class="profile-divider">|</span>
                            <span>关注 ${escapeHtml(followCount)}</span>
                            <span class="profile-divider">|</span>
                            <span>粉丝 ${escapeHtml(fanCount)}</span>
                        </div>
                    </div>
                </div>
                <div class="profile-info-row">
                    ${genderHtml}
                    <span class="profile-divider">|</span>
                    <span title="百度ID: ${escapeAttr(user.user_id ?? "-")}">ID ${safeUid}</span>
                    <span class="profile-divider">|</span>
                    <span>吧龄 ${ageText}</span>
                    <span class="profile-divider">|</span>
                    <span>${safeIp}</span>
                </div>
                <div class="profile-sign">${safeSign}</div>
            </div>
        `;
        el.userInfo.querySelectorAll(".user-avatar-sm").forEach(img => {
            img.addEventListener("error", () => {
                img.replaceWith(createAvatarFallback("user-avatar-sm", img.dataset.initial || "?"));
            });
        });
        el.userInfo.querySelectorAll(".profile-avatar-lg").forEach(img => {
            img.addEventListener("error", () => {
                img.replaceWith(createAvatarFallback("profile-avatar-lg", img.dataset.initial || "?"));
            });
        });
        el.userInfo.style.display = "inline-flex";
    } else {
        el.userInfo.innerHTML = "";
        el.userInfo.style.display = "none";
    }

    renderAccountSwitcherList();
}

export function openModal(prefill = "") {
    el.modalError.textContent = "";
    el.bdussInput.value = prefill;
    syncBdussSubmitButton();
    renderAccountManagerList();
    el.bdussModal.classList.add("show");
    setTimeout(() => el.bdussInput.focus(), 50);
}

export function closeModal() {
    el.bdussModal.classList.remove("show");
}

function clearSessionForAccountSwitch() {
    resetAccountSessionState();
    el.searchInput.value = "";
    resetForumsPanel("正在切换账号并加载已关注贴吧...");
    resetChatroomsPanel();
    resetChatPanel();
}

export async function verifyBduss(bduss) {
    state.verifyingBduss = true;
    el.btnCloseBdussModal.disabled = true;
    syncBdussSubmitButton();
    el.modalError.textContent = "正在核对 BDUSS...";

    try {
        const userInfo = await api.setBduss(bduss);
        if (!userInfo || !userInfo.user_id) {
            throw new Error("BDUSS 无效或未获取到用户信息");
        }

        const isAccountChanged = Boolean(
            state.user?.user_id && Number(state.user.user_id) !== Number(userInfo.user_id)
        );
        if (isAccountChanged) {
            clearSessionForAccountSwitch();
        }

        await upsertAccountInUiConfig(userInfo, bduss);
        setVerifiedUI(true, userInfo);
        closeModal();
        await loadFollowForums();
    } catch (err) {
        if (!state.verified) {
            setVerifiedUI(false, null);
        }
        el.modalError.textContent = `核对失败：${err.message || "请检查 BDUSS 是否有效"}`;
    } finally {
        state.verifyingBduss = false;
        el.btnCloseBdussModal.disabled = false;
        syncBdussSubmitButton();
    }
}

async function handleConfirmSwitchAccount() {
    const target = state.pendingSwitchAccount;
    if (!target || !target.bduss || state.switchingAccount) return;

    state.switchingAccount = true;
    el.btnConfirmSwitchAccount.disabled = true;
    el.btnCancelSwitchAccount.disabled = true;
    el.switchAccountError.textContent = "正在切换账号...";

    try {
        const userInfo = await api.setBduss(target.bduss);
        if (!userInfo || !userInfo.user_id) {
            throw new Error("该账号 BDUSS 已失效，请重新在账号管理中添加");
        }

        clearSessionForAccountSwitch();
        await upsertAccountInUiConfig(userInfo, target.bduss);
        setVerifiedUI(true, userInfo);
        closeSwitchAccountModal();
        await loadFollowForums();
    } catch (err) {
        el.switchAccountError.textContent = `切换失败：${err.message || "请检查 BDUSS 是否有效"}`;
        el.btnConfirmSwitchAccount.disabled = false;
        el.btnCancelSwitchAccount.disabled = false;
    } finally {
        state.switchingAccount = false;
    }
}

export async function initAccountAuth() {
    await loadInitialUiConfig();

    try {
        const userInfo = await api.autoLogin();
        if (userInfo && userInfo.user_id) {
            await upsertAccountInUiConfig(userInfo, "");
            setVerifiedUI(true, userInfo);
            closeModal();
            await loadFollowForums();
            return;
        }
    } catch (_) {
        const activeAcc = (state.uiConfig.bduss_list || []).find(item => item.active && item.bduss);
        if (activeAcc) {
            try {
                const userInfo = await api.setBduss(activeAcc.bduss);
                if (userInfo && userInfo.user_id) {
                    await upsertAccountInUiConfig(userInfo, activeAcc.bduss);
                    setVerifiedUI(true, userInfo);
                    closeModal();
                    await loadFollowForums();
                    return;
                }
            } catch (_) {}
        }
    }

    openModal("");
}

export function initAccountModalEvents() {
    syncBdussSubmitButton();

    el.btnOpenModal.addEventListener("click", () => {
        closeAccountSwitcher();
        openModal("");
    });

    el.bdussInput.addEventListener("input", () => {
        el.modalError.textContent = "";
        syncBdussSubmitButton();
    });

    el.btnConfirmBduss.addEventListener("click", () => {
        const val = el.bdussInput.value.trim();
        if (!val) {
            el.modalError.textContent = "BDUSS 不能为空";
            syncBdussSubmitButton();
            return;
        }
        verifyBduss(val);
    });

    el.bdussInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !el.btnConfirmBduss.disabled) {
            el.btnConfirmBduss.click();
        }
    });

    el.btnCloseBdussModal.addEventListener("click", () => {
        if (!state.verifyingBduss) closeModal();
    });

    el.bdussModal.addEventListener("click", (e) => {
        if (e.target === el.bdussModal && !state.verifyingBduss) {
            closeModal();
        }
    });

    el.btnToggleAccountSwitcher.addEventListener("click", (e) => {
        e.stopPropagation();
        renderAccountSwitcherList();
        el.accountSwitcherDropdown.classList.toggle("show");
    });

    document.addEventListener("click", (e) => {
        if (!el.accountSwitcherWrap.contains(e.target)) {
            closeAccountSwitcher();
        }
    });

    el.btnCancelSwitchAccount.addEventListener("click", () => {
        if (!state.switchingAccount) closeSwitchAccountModal();
    });

    el.btnConfirmSwitchAccount.addEventListener("click", handleConfirmSwitchAccount);

    el.switchAccountModal.addEventListener("click", (e) => {
        if (e.target === el.switchAccountModal && !state.switchingAccount) {
            closeSwitchAccountModal();
        }
    });
}