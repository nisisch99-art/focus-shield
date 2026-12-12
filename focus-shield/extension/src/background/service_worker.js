/* global chrome, importScripts, FocusConfig */
importScripts("/src/shared/config.js");

const ALARM_END = "focusshield-study-end";
const ALARM_TICK = "focusshield-study-tick";
const DYNAMIC_RULE_BASE_ID = 1000;

async function getState() {
  const data = await chrome.storage.local.get(["settings", "stats"]);
  const settings = { ...FocusConfig.DEFAULT_SETTINGS, ...(data.settings || {}) };
  let stats = { ...FocusConfig.createDefaultStats(), ...(data.stats || {}) };

  const today = FocusConfig.getTodayKey();
  if (stats.date !== today) {
    stats.date = today;
    stats.focusMinutesToday = 0;
    await chrome.storage.local.set({ stats });
  }

  if (settings.studyModeActive && settings.studyEndTime && Date.now() >= settings.studyEndTime) {
    await completeStudySession(settings, stats, true);
    return getState();
  }

  return { settings, stats };
}

async function syncStaticRuleset(adBlockerEnabled) {
  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds: adBlockerEnabled ? ["ads_trackers"] : [],
      disableRulesetIds: adBlockerEnabled ? [] : ["ads_trackers"]
    });
  } catch (err) {
    console.warn("FocusShield: failed to toggle static ruleset", err);
  }
}

async function syncDynamicBlockRules(settings) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);

  const addRules = [];
  if (settings.studyModeActive) {
    const whitelist = settings.whitelistDomains || [];
    const blocked = (settings.blockedDomains || [])
      .map(FocusConfig.normalizeDomain)
      .filter((d) => d && !whitelist.some((w) => FocusConfig.domainMatches(d, w)));

    blocked.forEach((domain, index) => {
      const redirectUrl = chrome.runtime.getURL(
        `src/pages/blocked.html?site=${encodeURIComponent(domain)}`
      );
      addRules.push({
        id: DYNAMIC_RULE_BASE_ID + index,
        priority: 2,
        action: {
          type: "redirect",
          redirect: { url: redirectUrl }
        },
        condition: {
          urlFilter: `||${domain}^`,
          resourceTypes: ["main_frame"]
        }
      });
    });
  }

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules
  });
}

async function updateBadge(settings) {
  if (!settings.studyModeActive || !settings.studyEndTime) {
    await chrome.action.setBadgeText({ text: "" });
    return;
  }
  const remainingMs = Math.max(0, settings.studyEndTime - Date.now());
  const remainingMins = Math.ceil(remainingMs / 60000);
  await chrome.action.setBadgeBackgroundColor({ color: "#10B981" });
  await chrome.action.setBadgeText({ text: `${remainingMins}m` });
}

function updateStreak(stats) {
  const today = FocusConfig.getTodayKey();
  if (stats.lastStudyDate === today) return;
  if (!stats.lastStudyDate) {
    stats.streakDays = 1;
  } else {
    const prev = new Date(stats.lastStudyDate + "T00:00:00");
    const curr = new Date(today + "T00:00:00");
    const diffDays = Math.round((curr - prev) / 86400000);
    stats.streakDays = diffDays === 1 ? (stats.streakDays || 0) + 1 : 1;
  }
  stats.lastStudyDate = today;
}

async function completeStudySession(settings, stats, finishedFull) {
  const elapsedMs = settings.studyStartTime
    ? Math.max(0, Math.min(Date.now(), settings.studyEndTime || Date.now()) - settings.studyStartTime)
    : 0;
  const creditedMins = finishedFull
    ? settings.studyDurationMinutes
    : Math.floor(elapsedMinsSafe(elapsedMs));

  if (creditedMins > 0) {
    stats.focusMinutesToday += creditedMins;
    stats.totalFocusMinutes += creditedMins;
    updateStreak(stats);
  }
  if (finishedFull) {
    stats.sessionsCompleted += 1;
  }

  settings.studyModeActive = false;
  settings.studyEndTime = null;
  settings.studyStartTime = null;

  await chrome.alarms.clear(ALARM_END);
  await chrome.alarms.clear(ALARM_TICK);
  await chrome.storage.local.set({ settings, stats });
  await syncDynamicBlockRules(settings);
  await updateBadge(settings);
}

function elapsedMinsSafe(ms) {
  return ms / 60000;
}

async function startStudySession(minutes) {
  const { settings, stats } = await getState();
  const dur = Math.max(1, Math.min(240, Number(minutes) || settings.studyDurationMinutes || 25));
  const now = Date.now();

  settings.studyDurationMinutes = dur;
  settings.studyModeActive = true;
  settings.studyStartTime = now;
  settings.studyEndTime = now + dur * 60000;

  await chrome.storage.local.set({ settings, stats });
  await chrome.alarms.clear(ALARM_END);
  await chrome.alarms.clear(ALARM_TICK);
  await chrome.alarms.create(ALARM_END, { when: settings.studyEndTime });
  await chrome.alarms.create(ALARM_TICK, { periodInMinutes: 1 });

  await syncDynamicBlockRules(settings);
  await updateBadge(settings);

  // Sweep already-open tabs so distraction blocking takes effect immediately
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id && tab.url) {
      await checkTabAndRedirect(tab.id, tab.url);
    }
  }
  return { settings, stats };
}

async function checkTabAndRedirect(tabId, rawUrl) {
  if (!rawUrl || !rawUrl.startsWith("http")) return;
  const { settings } = await getState();
  if (!settings.studyModeActive) return;

  let hostname = "";
  try {
    hostname = new URL(rawUrl).hostname;
  } catch {
    return;
  }

  const whitelist = settings.whitelistDomains || [];
  if (whitelist.some((w) => FocusConfig.domainMatches(hostname, w))) return;

  const matchedRule = (settings.blockedDomains || []).find((d) =>
    FocusConfig.domainMatches(hostname, d)
  );
  if (matchedRule) {
    const blockedPage = chrome.runtime.getURL(
      `src/pages/blocked.html?site=${encodeURIComponent(matchedRule)}`
    );
    chrome.tabs.update(tabId, { url: blockedPage }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const { settings, stats } = await getState();
  await chrome.storage.local.set({ settings, stats });
  await syncStaticRuleset(settings.adBlockerEnabled);
  await syncDynamicBlockRules(settings);
  await updateBadge(settings);
});

chrome.runtime.onStartup.addListener(async () => {
  const { settings } = await getState();
  await syncStaticRuleset(settings.adBlockerEnabled);
  await syncDynamicBlockRules(settings);
  await updateBadge(settings);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_END) {
    const { settings, stats } = await getState();
    if (settings.studyModeActive) {
      await completeStudySession(settings, stats, true);
    }
  } else if (alarm.name === ALARM_TICK) {
    const { settings } = await getState();
    await updateBadge(settings);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    checkTabAndRedirect(tabId, changeInfo.url);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (!msg || !msg.type) {
      sendResponse({ ok: false });
      return;
    }

    if (msg.type === "GET_STATE") {
      const state = await getState();
      sendResponse({ ok: true, ...state });
      return;
    }

    if (msg.type === "UPDATE_SETTINGS") {
      const { settings, stats } = await getState();
      const updated = { ...settings, ...(msg.patch || {}) };
      await chrome.storage.local.set({ settings: updated, stats });
      await syncStaticRuleset(updated.adBlockerEnabled);
      await syncDynamicBlockRules(updated);
      await updateBadge(updated);
      sendResponse({ ok: true, settings: updated, stats });
      return;
    }

    if (msg.type === "START_STUDY") {
      const state = await startStudySession(msg.minutes);
      sendResponse({ ok: true, ...state });
      return;
    }

    if (msg.type === "STOP_STUDY") {
      const { settings, stats } = await getState();
      await completeStudySession(settings, stats, false);
      const next = await getState();
      sendResponse({ ok: true, ...next });
      return;
    }

    if (msg.type === "RECORD_BLOCK") {
      const { settings, stats } = await getState();
      stats.distractionsBlocked += Number(msg.count) || 1;
      await chrome.storage.local.set({ stats });
      sendResponse({ ok: true, settings, stats });
      return;
    }

    if (msg.type === "RECORD_CLUTTER") {
      const { settings, stats } = await getState();
      stats.clutterRemoved += Number(msg.count) || 1;
      await chrome.storage.local.set({ stats });
      sendResponse({ ok: true, settings, stats });
      return;
    }

    if (msg.type === "SAVE_NOTES") {
      const { settings, stats } = await getState();
      stats.lectureNotes = Array.isArray(msg.notes) ? msg.notes.slice(0, 100) : [];
      await chrome.storage.local.set({ stats });
      sendResponse({ ok: true, settings, stats });
      return;
    }

    if (msg.type === "RESET_STATS") {
      const { settings } = await getState();
      const freshStats = FocusConfig.createDefaultStats();
      await chrome.storage.local.set({ stats: freshStats });
      sendResponse({ ok: true, settings, stats: freshStats });
      return;
    }

    sendResponse({ ok: false, error: "Unknown message type" });
  })();

  return true;
});
