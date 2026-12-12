/* global chrome, FocusConfig */
(function () {
  "use strict";

  let currentSettings = { ...FocusConfig.DEFAULT_SETTINGS };
  let lastUrl = location.href;
  let shortsRedirectedFor = "";

  function isYouTube() {
    return location.hostname.endsWith("youtube.com");
  }

  function applyClasses(settings) {
    const root = document.documentElement;
    if (!root) return;

    const studyActive = Boolean(settings.studyModeActive);
    const lockFeeds = studyActive && Boolean(settings.examLockFeeds);

    root.classList.toggle("fs-ads-enabled", Boolean(settings.adBlockerEnabled));
    root.classList.toggle("fs-yt-hide-shorts", Boolean(settings.ytHideShorts || studyActive));
    root.classList.toggle("fs-yt-hide-home", Boolean(settings.ytHideHomeFeed || lockFeeds));
    root.classList.toggle("fs-yt-hide-sidebar", Boolean(settings.ytHideSidebar || lockFeeds));
    root.classList.toggle("fs-yt-hide-comments", Boolean(settings.ytHideComments));
    root.classList.toggle("fs-social-hide-feeds", Boolean(settings.socialHideFeeds || lockFeeds));

    if (isYouTube()) {
      syncHomeBanner(Boolean(settings.ytHideHomeFeed || lockFeeds));
      handleShortsNavigation(Boolean(settings.ytHideShorts || studyActive));
    }
  }

  function syncHomeBanner(shouldHideHome) {
    const existing = document.getElementById("focusshield-home-banner");
    const isHomePage = location.pathname === "/" || location.pathname === "";

    if (!shouldHideHome || !isHomePage) {
      if (existing) existing.remove();
      return;
    }

    if (existing) return;

    const attach = () => {
      if (document.getElementById("focusshield-home-banner")) return;
      const host = document.querySelector("ytd-browse[page-subtype='home'] #primary") || document.body;
      if (!host) return;
      const banner = document.createElement("div");
      banner.id = "focusshield-home-banner";
      banner.innerHTML = `
        <h2>FocusShield Study Mode Active</h2>
        <p>YouTube's home feed &amp; Shorts are hidden so you don't lose hours scrolling.<br/>
        Use the <strong>Search bar</strong> above to jump straight to your lecture or playlist.</p>
      `;
      host.prepend(banner);
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", attach, { once: true });
    } else {
      attach();
    }
  }

  function handleShortsNavigation(blockShorts) {
    if (!blockShorts) return;
    if (!location.pathname.startsWith("/shorts/")) {
      shortsRedirectedFor = "";
      return;
    }
    if (shortsRedirectedFor === location.href) return;
    shortsRedirectedFor = location.href;

    const shortId = location.pathname.split("/shorts/")[1]?.split("/")[0]?.split("?")[0] || "";
    const blockedUrl = chrome.runtime.getURL(
      `src/pages/blocked.html?site=${encodeURIComponent("YouTube Shorts")}&yt=${encodeURIComponent(shortId)}`
    );
    location.replace(blockedUrl);
  }

  function loadAndApply() {
    chrome.storage.local.get(["settings"], (data) => {
      currentSettings = { ...FocusConfig.DEFAULT_SETTINGS, ...(data.settings || {}) };
      applyClasses(currentSettings);
    });
  }

  loadAndApply();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings) {
      currentSettings = { ...FocusConfig.DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
      applyClasses(currentSettings);
    }
  });

  // Handle YouTube & social media SPA navigation
  window.addEventListener("yt-navigate-finish", () => applyClasses(currentSettings));
  window.addEventListener("popstate", () => applyClasses(currentSettings));
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      applyClasses(currentSettings);
    }
  }, 800);
})();
