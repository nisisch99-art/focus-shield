(function (root) {
  "use strict";

  const DEFAULT_SETTINGS = {
    adBlockerEnabled: true,
    studyModeActive: false,
    studyEndTime: null,
    studyStartTime: null,
    studyDurationMinutes: 25,
    ytHideShorts: true,
    ytHideHomeFeed: false,
    ytHideSidebar: true,
    ytHideComments: false,
    examLockFeeds: true,
    socialHideFeeds: true,
    webCleanPopups: true,
    blockedDomains: [
      "instagram.com",
      "tiktok.com",
      "reddit.com",
      "x.com",
      "twitter.com",
      "facebook.com",
      "netflix.com",
      "twitch.tv"
    ],
    whitelistDomains: [
      "youtube.com",
      "khanacademy.org",
      "coursera.org",
      "ncert.nic.in",
      "wikipedia.org",
      "docs.google.com"
    ],
    donateUrl: ""
  };

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function createDefaultStats() {
    return {
      date: getTodayKey(),
      focusMinutesToday: 0,
      totalFocusMinutes: 0,
      sessionsCompleted: 0,
      streakDays: 0,
      lastStudyDate: "",
      distractionsBlocked: 0,
      clutterRemoved: 0,
      lectureNotes: []
    };
  }

  function normalizeDomain(input) {
    if (!input || typeof input !== "string") return "";
    let cleaned = input.trim().toLowerCase();
    cleaned = cleaned.replace(/^https?:\/\//, "");
    cleaned = cleaned.replace(/^www\./, "");
    cleaned = cleaned.split("/")[0].split("?")[0].split("#")[0].split(":")[0];
    if (!cleaned || !cleaned.includes(".") || /\s/.test(cleaned)) return "";
    return cleaned;
  }

  function domainMatches(hostname, ruleDomain) {
    if (!hostname || !ruleDomain) return false;
    const host = hostname.toLowerCase().replace(/^www\./, "");
    const rule = ruleDomain.toLowerCase().replace(/^www\./, "");
    return host === rule || host.endsWith("." + rule);
  }

  root.FocusConfig = {
    DEFAULT_SETTINGS,
    getTodayKey,
    createDefaultStats,
    normalizeDomain,
    domainMatches
  };
})(typeof self !== "undefined" ? self : window);
