import { getReadingOffset, invalidateReadingOffset } from "./reading-layout";

interface Bookmark {
  path: string;
  heading: string;
  fraction: number;
  ratio: number;
  savedAt: number;
}
const STORAGE_KEY = "hananiwa:reading:v1";
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const LONG_READ_MINUTES = 15;
let dispose: (() => void) | undefined;

function readBookmarks(): Bookmark[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Bookmark =>
      typeof item?.path === "string" && typeof item.heading === "string" &&
      Number.isFinite(item.fraction) && item.fraction >= 0 && item.fraction <= 1 &&
      Number.isFinite(item.ratio) && item.ratio >= 0 && item.ratio < 0.98 &&
      Number.isFinite(item.savedAt) && item.savedAt <= Date.now() && Date.now() - item.savedAt < MAX_AGE,
    ).slice(-40);
  } catch { return []; }
}

function initImageLightbox(article: HTMLElement, signal: AbortSignal) {
  let dialog: HTMLDialogElement | null = null;
  let previewImg: HTMLImageElement | null = null;
  let captionEl: HTMLElement | null = null;
  let counterEl: HTMLElement | null = null;
  let prevBtn: HTMLButtonElement | null = null;
  let nextBtn: HTMLButtonElement | null = null;
  let gallery: HTMLImageElement[] = [];
  let currentIndex = -1;

  function renderAt(index: number) {
    if (!previewImg || !captionEl || !counterEl || !prevBtn || !nextBtn || !gallery.length) return;
    currentIndex = Math.max(0, Math.min(index, gallery.length - 1));
    const target = gallery[currentIndex];
    previewImg.src = target.currentSrc || target.src;
    if (target.srcset) {
      previewImg.srcset = target.srcset;
      previewImg.sizes = "92vw";
    } else {
      previewImg.removeAttribute("srcset");
      previewImg.removeAttribute("sizes");
    }
    const alt = target.alt?.trim() || "";
    previewImg.alt = alt;
    captionEl.textContent = alt;
    captionEl.hidden = !alt;

    const multi = gallery.length > 1;
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    counterEl.hidden = !multi;
    if (multi) {
      counterEl.textContent = `${currentIndex + 1} / ${gallery.length}`;
      prevBtn.disabled = currentIndex === 0;
      nextBtn.disabled = currentIndex === gallery.length - 1;
    }
  }

  function ensureDialog() {
    if (dialog && dialog.isConnected) return dialog;
    dialog = document.createElement("dialog");
    dialog.className = "image-lightbox";
    dialog.setAttribute("aria-label", "图片放大预览");

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "image-lightbox-close";
    closeBtn.setAttribute("aria-label", "关闭预览");
    closeBtn.textContent = "✕";

    prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "image-lightbox-nav image-lightbox-prev";
    prevBtn.setAttribute("aria-label", "上一张图片");
    prevBtn.textContent = "‹";
    prevBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (currentIndex > 0) renderAt(currentIndex - 1);
    });

    previewImg = document.createElement("img");
    previewImg.className = "image-lightbox-img";
    previewImg.decoding = "async";

    nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "image-lightbox-nav image-lightbox-next";
    nextBtn.setAttribute("aria-label", "下一张图片");
    nextBtn.textContent = "›";
    nextBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (currentIndex < gallery.length - 1) renderAt(currentIndex + 1);
    });

    const meta = document.createElement("div");
    meta.className = "image-lightbox-meta";

    counterEl = document.createElement("span");
    counterEl.className = "image-lightbox-counter";

    captionEl = document.createElement("p");
    captionEl.className = "image-lightbox-caption";

    meta.append(counterEl, captionEl);
    dialog.append(closeBtn, prevBtn, previewImg, nextBtn, meta);
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog || event.target === closeBtn || event.target === previewImg) {
        dialog?.close();
      }
    });
    dialog.addEventListener("keydown", (event) => {
      if (!dialog?.open || gallery.length <= 1) return;
      if (event.key === "ArrowLeft" && currentIndex > 0) {
        event.preventDefault();
        renderAt(currentIndex - 1);
      } else if (event.key === "ArrowRight" && currentIndex < gallery.length - 1) {
        event.preventDefault();
        renderAt(currentIndex + 1);
      }
    });
    document.body.appendChild(dialog);
    return dialog;
  }

  article.addEventListener("click", (event) => {
    if (!(event.target instanceof HTMLImageElement)) return;
    if (event.target.closest("a, button, .not-content")) return;

    gallery = [...article.querySelectorAll<HTMLImageElement>("img")].filter(
      (img) => !img.closest("a, button, .not-content")
    );
    const idx = gallery.indexOf(event.target);
    if (idx < 0) gallery = [event.target];

    const dlg = ensureDialog();
    renderAt(Math.max(0, idx));
    if (!dlg.open) dlg.showModal();
  }, { signal });

  signal.addEventListener("abort", () => {
    if (dialog?.open) dialog.close();
    dialog?.remove();
    dialog = null;
  }, { once: true });
}

export function initArticleReading() {
  dispose?.();
  dispose = undefined;
  const bar = document.querySelector<HTMLElement>(".reading-progress");
  const title = document.querySelector<HTMLElement>("[data-article-reading]");
  const article = document.querySelector<HTMLElement>("main .sl-markdown-content");
  if (!bar) return;
  bar.hidden = !title || !article || !!article.querySelector(":scope > .not-content");
  if (bar.hidden || !article || !title) return;

  const controller = new AbortController();
  const { signal } = controller;
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const headings = [...article.querySelectorAll<HTMLElement>("h2[id], h3[id], h4[id]")];
  let headingTops: number[] = [];
  const canSave = Number(title.dataset.readingMinutes) >= LONG_READ_MINUTES;
  let start = 0;
  let end = 0;
  let ratio = 0;
  let frame = 0;
  let saveTimer = 0;
  let dirty = false;
  let notice: HTMLElement | undefined;

  initImageLightbox(article, signal);

  const measure = () => {
    invalidateReadingOffset();
    const scrollY = window.scrollY;
    const rect = article.getBoundingClientRect();
    start = rect.top + scrollY;
    end = rect.bottom + scrollY;
    headingTops = headings.map((h) => h.getBoundingClientRect().top + scrollY);
  };
  const update = () => {
    const offset = getReadingOffset();
    const range = Math.max(0, end - start - (window.innerHeight - offset));
    ratio = range > 0 ? Math.min(1, Math.max(0, (window.scrollY + offset - start) / range)) : 1;
    bar.style.transform = `scaleX(${ratio})`;
  };
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (!canSave || !dirty) return;
    dirty = false;
    update();
    try {
      const bookmarks = readBookmarks().filter((bookmark) => bookmark.path !== path);
      if (ratio >= 0.03 && ratio < 0.98) {
        const position = window.scrollY + getReadingOffset();
        let currentIndex = -1;
        let currentTop = start;
        for (let i = 0; i < headings.length; i++) {
          const top = headingTops[i] ?? (headings[i].getBoundingClientRect().top + window.scrollY);
          if (top > position) break;
          currentIndex = i;
          currentTop = top;
        }
        const current = currentIndex >= 0 ? headings[currentIndex] : undefined;
        const nextIndex = currentIndex >= 0 ? currentIndex + 1 : 0;
        const nextTop = nextIndex < headings.length
          ? (headingTops[nextIndex] ?? (headings[nextIndex].getBoundingClientRect().top + window.scrollY))
          : end;
        bookmarks.push({ path, heading: current?.id ?? "", fraction: Math.min(1, Math.max(0,
          (position - currentTop) / Math.max(1, nextTop - currentTop))), ratio, savedAt: Date.now() });
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks.slice(-40)));
    } catch { /* Private browsing/quota errors must not interrupt reading. */ }
  };
  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; update(); });
  };

  const bookmark = canSave ? readBookmarks().find((item) => item.path === path) : undefined;
  // Explicit fragment links and browser-restored scroll positions take precedence.
  if (bookmark && !location.hash && window.scrollY < 100) {
    notice = document.createElement("div");
    notice.className = "reading-resume";
    notice.setAttribute("role", "status");
    const label = document.createElement("span");
    label.textContent = `上次读到 ${Math.round(bookmark.ratio * 100)}%`;
    const resume = document.createElement("button");
    resume.type = "button";
    resume.textContent = "继续";
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.textContent = "×";
    dismiss.setAttribute("aria-label", "忽略阅读进度");
    notice.append(label, resume, dismiss);
    title.append(notice);
    resume.addEventListener("click", () => {
      measure();
      const headingIndex = headings.findIndex((item) => item.id === bookmark.heading);
      const heading = headingIndex >= 0 ? headings[headingIndex] : undefined;
      const nextIndex = headingIndex >= 0 ? headingIndex + 1 : 0;
      const base = headingIndex >= 0 ? headingTops[headingIndex] : start;
      const limit = nextIndex < headings.length ? headingTops[nextIndex] : end;
      const position = heading || !bookmark.heading
        ? base + bookmark.fraction * (limit - base)
        : start + bookmark.ratio * Math.max(0, end - start - window.innerHeight + getReadingOffset());
      const previousStart = start;
      notice?.remove();
      measure();
      // Removing the notice shifts the whole article by the same amount.
      const target = position + start - previousStart;
      window.scrollTo({ top: Math.max(0, target - getReadingOffset()), behavior: "instant" });
      const focusTarget = heading ?? article;
      const previousTabindex = focusTarget.getAttribute("tabindex");
      focusTarget.setAttribute("tabindex", "-1");
      focusTarget.focus({ preventScroll: true });
      if (previousTabindex === null) focusTarget.removeAttribute("tabindex");
      else focusTarget.setAttribute("tabindex", previousTabindex);
      dirty = true;
      update();
    }, { signal });
    dismiss.addEventListener("click", () => {
      notice?.remove();
      const heading = title.querySelector<HTMLElement>("h1");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
      heading?.removeAttribute("tabindex");
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(readBookmarks().filter((item) => item.path !== path))); } catch { /* optional storage */ }
      measure();
      update();
    }, { signal });
  }

  measure();
  update();
  window.addEventListener("scroll", () => {
    schedule();
    if (canSave) {
      dirty = true;
      if (!saveTimer) saveTimer = window.setTimeout(save, 1500);
    }
  }, { passive: true, signal });
  window.addEventListener("resize", () => { measure(); schedule(); }, { passive: true, signal });
  window.addEventListener("pagehide", save, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); }, { signal });
  const observer = new ResizeObserver(() => { measure(); schedule(); });
  document.fonts?.ready.then(() => { if (!signal.aborted) { measure(); schedule(); } });
  // Title (including the notice) and content can resize as fonts/images load.
  observer.observe(article);
  observer.observe(title);
  dispose = () => {
    save();
    controller.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(saveTimer);
    notice?.remove();
  };
}

document.addEventListener("astro:before-swap", () => { dispose?.(); dispose = undefined; });
