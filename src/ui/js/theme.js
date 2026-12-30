import { el } from "./config.js";
import { state } from "./state.js";
import { api } from "./api.js";

let currentZoom = 1.1;

function applyZoom(next) {
    currentZoom = Math.min(1.6, Math.max(0.7, Number(next.toFixed(2))));
    document.documentElement.style.zoom = String(currentZoom);
}

function getActiveThemeType() {
    const list = Array.isArray(state.uiConfig?.theme_list) ? state.uiConfig.theme_list : [];
    const activeItem = list.find(item => item.active);
    return Number(activeItem?.type ?? 0);
}

export function applyThemeByType(themeType) {
    const isDark = Number(themeType) === 1;
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    if (el.btnToggleTheme) {
        el.btnToggleTheme.textContent = isDark ? "浅色模式" : "深色模式";
    }
}

export async function saveThemeChoice(nextType) {
    const list = Array.isArray(state.uiConfig?.theme_list) && state.uiConfig.theme_list.length
        ? state.uiConfig.theme_list
        : [
            { name: "浅色模式", type: 0, active: true },
            { name: "深色模式", type: 1, active: false }
        ];

    state.uiConfig.theme_list = list.map(item => ({
        ...item,
        active: Number(item.type) === Number(nextType)
    }));

    applyThemeByType(nextType);

    try {
        await api.setUiConfig(state.uiConfig);
    } catch (_) {
        // 忽略单次保存失败
    }
}

export function syncThemeFromUiConfig() {
    applyThemeByType(getActiveThemeType());
}

export function initThemeAndZoom() {
    document.documentElement.style.zoom = String(currentZoom);
    syncThemeFromUiConfig();

    el.btnToggleTheme.addEventListener("click", () => {
        const currentType = document.documentElement.getAttribute("data-theme") === "dark" ? 1 : 0;
        const nextType = currentType === 1 ? 0 : 1;
        saveThemeChoice(nextType);
    });

    window.addEventListener("wheel", (e) => {
        if (e.ctrlKey) {
            e.preventDefault();
            applyZoom(currentZoom + (e.deltaY < 0 ? 0.1 : -0.1));
        }
    }, { passive: false });

    window.addEventListener("keydown", (e) => {
        if (!e.ctrlKey) return;
        if (e.key === "=" || e.key === "+") {
            e.preventDefault();
            applyZoom(currentZoom + 0.1);
        } else if (e.key === "-") {
            e.preventDefault();
            applyZoom(currentZoom - 0.1);
        } else if (e.key === "0") {
            e.preventDefault();
            applyZoom(1);
        }
    });
}