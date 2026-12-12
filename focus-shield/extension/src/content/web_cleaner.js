/* global chrome */
(function () {
  "use strict";

  const CLUTTER_SELECTORS = [
    "ins.adsbygoogle",
    "[id^='div-gpt-ad']",
    "[id*='taboola']",
    "[class*='taboola']",
    "[id*='outbrain']",
    "[class*='outbrain']",
    ".fc-consent-root",
    ".qc-cmp2-container",
    "#onetrust-consent-sdk",
    "#CybotCookiebotDialog"
  ];

  let readerActive = false;

  function cleanPageClutter() {
    let removed = 0;
    for (const sel of CLUTTER_SELECTORS) {
      const nodes = document.querySelectorAll(sel);
      nodes.forEach((el) => {
        if (el.dataset.fsCleaned) return;
        el.dataset.fsCleaned = "1";
        el.style.setProperty("display", "none", "important");
        removed += 1;
      });
    }

    // Unlock scroll if a cookie/newsletter modal froze the page
    if (removed > 0 && document.body) {
      const style = getComputedStyle(document.body);
      if (style.overflow === "hidden") {
        document.body.style.setProperty("overflow", "auto", "important");
      }
      try {
        chrome.runtime.sendMessage({ type: "RECORD_CLUTTER", count: removed }).catch(() => {});
      } catch {
        // Ignore if background is asleep
      }
    }
  }

  function extractArticleText() {
    const candidate =
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.querySelector("[role='main']") ||
      document.body;

    const clone = candidate.cloneNode(true);
    clone
      .querySelectorAll("script, style, nav, header, footer, aside, iframe, ins, button, form")
      .forEach((el) => el.remove());

    const blocks = [];
    clone.querySelectorAll("h1, h2, h3, h4, p, li, pre, blockquote").forEach((el) => {
      const text = el.innerText.trim();
      if (text.length < 2) return;
      const tag = el.tagName.toLowerCase();
      blocks.push({ tag, text });
    });

    return {
      title: document.title || location.hostname,
      blocks: blocks.slice(0, 300)
    };
  }

  function toggleReaderMode() {
    const existing = document.getElementById("focusshield-reader-overlay");
    if (existing) {
      existing.remove();
      document.documentElement.style.overflow = "";
      readerActive = false;
      return { readerActive };
    }

    const { title, blocks } = extractArticleText();
    const overlay = document.createElement("div");
    overlay.id = "focusshield-reader-overlay";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      backgroundColor: "#0f172a",
      color: "#e2e8f0",
      overflowY: "auto",
      padding: "36px 20px 80px 20px",
      fontFamily: "Georgia, Cambria, 'Times New Roman', serif"
    });

    const container = document.createElement("div");
    Object.assign(container.style, {
      maxWidth: "740px",
      margin: "0 auto",
      lineHeight: "1.75",
      fontSize: "19px"
    });

    const toolbar = document.createElement("div");
    Object.assign(toolbar.style, {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: "28px",
      paddingBottom: "14px",
      borderBottom: "1px solid #334155",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      fontSize: "13px"
    });

    const badge = document.createElement("span");
    badge.textContent = "FocusShield Clean Reader";
    badge.style.color = "#34d399";
    badge.style.fontWeight = "700";

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Exit Reader";
    Object.assign(closeBtn.style, {
      background: "#1e293b",
      color: "#f8fafc",
      border: "1px solid #475569",
      borderRadius: "8px",
      padding: "6px 14px",
      cursor: "pointer",
      fontWeight: "600"
    });
    closeBtn.addEventListener("click", toggleReaderMode);

    toolbar.append(badge, closeBtn);
    container.appendChild(toolbar);

    const h1 = document.createElement("h1");
    h1.textContent = title;
    Object.assign(h1.style, {
      fontSize: "30px",
      lineHeight: "1.25",
      marginBottom: "24px",
      color: "#ffffff",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    });
    container.appendChild(h1);

    if (blocks.length === 0) {
      const p = document.createElement("p");
      p.textContent = "Could not extract article body cleanly on this page.";
      container.appendChild(p);
    } else {
      for (const b of blocks) {
        const el = document.createElement(b.tag === "li" ? "p" : b.tag);
        el.textContent = b.tag === "li" ? `• ${b.text}` : b.text;
        el.style.marginBottom = "16px";
        if (b.tag.startsWith("h")) {
          el.style.color = "#f8fafc";
          el.style.marginTop = "24px";
          el.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        } else if (b.tag === "pre") {
          Object.assign(el.style, {
            background: "#1e293b",
            padding: "12px",
            borderRadius: "8px",
            overflowX: "auto",
            fontSize: "14px",
            fontFamily: "monospace"
          });
        }
        container.appendChild(el);
      }
    }

    overlay.appendChild(container);
    document.body.appendChild(overlay);
    document.documentElement.style.overflow = "hidden";
    readerActive = true;
    return { readerActive };
  }

  chrome.storage.local.get(["settings"], (data) => {
    const enabled = data?.settings?.webCleanPopups !== false;
    if (enabled) {
      cleanPageClutter();
      setTimeout(cleanPageClutter, 1500);
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === "TOGGLE_READER_MODE") {
      sendResponse(toggleReaderMode());
      return false;
    }
    return false;
  });
})();
