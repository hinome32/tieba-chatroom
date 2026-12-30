import { el } from "./config.js";
import { state } from "./state.js";

let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let baseOffsetX = 0;
let baseOffsetY = 0;
let movedDuringDrag = false;

function renderImageTransform() {
    const { lightboxOffsetX: x, lightboxOffsetY: y, lightboxScale: s } = state;
    el.lightboxImg.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    el.lightboxScaleLabel.textContent = `${Math.round(s * 100)}%`;
}

export function applyLightboxScale(nextScale) {
    const clamped = Math.min(4, Math.max(0.25, Number(nextScale.toFixed(2))));
    state.lightboxScale = clamped;
    renderImageTransform();
}

export function resetLightboxView() {
    state.lightboxScale = 1;
    state.lightboxOffsetX = 0;
    state.lightboxOffsetY = 0;
    renderImageTransform();
}

export function openImageLightbox(url) {
    if (!url) return;
    isDragging = false;
    movedDuringDrag = false;
    el.lightboxImg.classList.remove("dragging");
    state.lightboxUrl = url;
    el.lightboxImg.src = url;
    resetLightboxView();
    el.imageLightbox.classList.add("show");
}

export function closeImageLightbox() {
    isDragging = false;
    movedDuringDrag = false;
    el.lightboxImg.classList.remove("dragging");
    el.imageLightbox.classList.remove("show");
    el.lightboxImg.src = "";
    state.lightboxUrl = "";
    state.lightboxScale = 1;
    state.lightboxOffsetX = 0;
    state.lightboxOffsetY = 0;
}

export async function downloadLightboxImage() {
    const url = state.lightboxUrl;
    if (!url) return;

    try {
        const resp = await fetch(url, { mode: "cors" });
        if (!resp.ok) throw new Error("fetch failed");
        const blob = await resp.blob();
        const ext = (blob.type.split("/")[1] || "png").split(";")[0];
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `chatroom_image_${Date.now()}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (_) {
        const a = document.createElement("a");
        a.href = url;
        a.download = `chatroom_image_${Date.now()}`;
        a.target = "_blank";
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
    }
}

export function initLightbox() {
    el.btnCloseLightbox.addEventListener("click", closeImageLightbox);

    el.imageLightbox.addEventListener("click", (e) => {
        if (movedDuringDrag) {
            movedDuringDrag = false;
            return;
        }
        if (e.target === el.imageLightbox || e.target === el.lightboxStage) {
            closeImageLightbox();
        }
    });

    // 鼠标左键拖动图片
    el.lightboxImg.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        isDragging = true;
        movedDuringDrag = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        baseOffsetX = state.lightboxOffsetX;
        baseOffsetY = state.lightboxOffsetY;
        el.lightboxImg.classList.add("dragging");
    });

    window.addEventListener("mousemove", (e) => {
        if (!isDragging) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
            movedDuringDrag = true;
        }
        state.lightboxOffsetX = Math.round(baseOffsetX + dx);
        state.lightboxOffsetY = Math.round(baseOffsetY + dy);
        renderImageTransform();
    });

    window.addEventListener("mouseup", (e) => {
        if (!isDragging || e.button !== 0) return;
        isDragging = false;
        el.lightboxImg.classList.remove("dragging");
    });

    el.btnZoomIn.addEventListener("click", () => applyLightboxScale(state.lightboxScale + 0.25));
    el.btnZoomOut.addEventListener("click", () => applyLightboxScale(state.lightboxScale - 0.25));
    el.btnZoomReset.addEventListener("click", resetLightboxView);
    el.btnDownloadImage.addEventListener("click", downloadLightboxImage);

    el.lightboxStage.addEventListener("wheel", (e) => {
        if (!el.imageLightbox.classList.contains("show")) return;
        e.preventDefault();
        applyLightboxScale(state.lightboxScale + (e.deltaY < 0 ? 0.15 : -0.15));
    }, { passive: false });
}