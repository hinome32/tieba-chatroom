import { el } from "./config.js";
import { initThemeAndZoom } from "./theme.js";
import { initLightbox, closeImageLightbox } from "./lightbox.js";
import { initForums, setOnForumSelect } from "./forums.js";
import { loadChatrooms, setOnRoomSelect, setOnRoomTip } from "./chatrooms.js";
import { initChat, enterChatroom, fetchAndRenderMessages } from "./chat.js";
import { initComposer, setOnMessageSent, setFooterTip } from "./composer.js";
import { initAccountModalEvents, initAccountAuth, closeModal, closeSwitchAccountModal } from "./account.js";

function wireModules() {
    setOnForumSelect((fid, fname) => {
        loadChatrooms(fid, fname);
    });

    setOnRoomSelect((roomId, roomName, roomForumName, roomGroupName) => {
        enterChatroom(roomId, roomName, roomForumName, roomGroupName);
    });

    setOnRoomTip((text, type) => {
        setFooterTip(text, type);
    });

    setOnMessageSent(async () => {
        await fetchAndRenderMessages({ mode: "latest", smoothScroll: true });
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            if (el.imageLightbox.classList.contains("show")) {
                closeImageLightbox();
            } else if (el.switchAccountModal.classList.contains("show") && !state.switchingAccount) {
                closeSwitchAccountModal();
            } else if (el.bdussModal.classList.contains("show") && !state.verifyingBduss) {
                closeModal();
            }
        }
    });
}

async function bootstrap() {
    initThemeAndZoom();
    initLightbox();
    initForums();
    initChat();
    initComposer();
    initAccountModalEvents();
    wireModules();
    await initAccountAuth();
}

bootstrap();

const openInBrowserLink = document.getElementById("openInBrowserLink");
if (openInBrowserLink) {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "webview") {
        // 跳转到浏览器时使用不带 ?mode=webview 的地址
        openInBrowserLink.href = `${window.location.origin}${window.location.pathname}`;
        openInBrowserLink.style.display = "inline-flex";
    } else {
        openInBrowserLink.remove();
    }
}