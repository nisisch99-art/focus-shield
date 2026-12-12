/* global chrome, FocusConfig */
(function () {
  "use strict";

  const statusPill = document.getElementById("status-pill");
  const timerDisplay = document.getElementById("timer-display");
  const presetRow = document.getElementById("preset-row");
  const customMins = document.getElementById("custom-mins");
  const studyBtn = document.getElementById("study-toggle-btn");

  const optAds = document.getElementById("opt-ads");
  const optShorts = document.getElementById("opt-shorts");
  const optSidebar = document.getElementById("opt-sidebar");
  const optHome = document.getElementById("opt-home");

  const statMins = document.getElementById("stat-mins");
  const statBlocks = document.getElementById("stat-blocks");
  const statStreak = document.getElementById("stat-streak");

  const readerBtn = document.getElementById("reader-btn");
  const hubBtn = document.getElementById("hub-btn");
  const notice = document.getElementById("notice");

  let state = {
    settings: { ...FocusConfig.DEFAULT_SETTINGS },
    stats: FocusConfig.createDefaultStats()
  };
  let tickInterval = null;

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function render() {
    const { settings, stats } = state;

    optAds.checked = Boolean(settings.adBlockerEnabled);
    optShorts.checked = Boolean(settings.ytHideShorts);
    optSidebar.checked = Boolean(settings.ytHideSidebar);
    optHome.checked = Boolean(settings.ytHideHomeFeed);

    statMins.textContent = `${stats.focusMinutesToday || 0}m`;
    statBlocks.textContent = String((stats.distractionsBlocked || 0) + (stats.clutterRemoved || 0));
    statStreak.textContent = `${stats.streakDays || 0}d`;

    if (settings.studyModeActive && settings.studyEndTime) {
      statusPill.textContent = "Study Lock On";
      statusPill.classList.remove("idle");
      presetRow.style.display = "none";
      studyBtn.textContent = "End Session Early";
      studyBtn.className = "btn btn-danger";
      updateTimerText();
    } else {
      statusPill.textContent = settings.adBlockerEnabled ? "Shield Ready" : "Ads Unblocked";
      statusPill.classList.add("idle");
      presetRow.style.display = "flex";
      const mins = Number(customMins.value) || settings.studyDurationMinutes || 25;
      timerDisplay.textContent = `${String(mins).padStart(2, "0")}:00`;
      studyBtn.textContent = "Start Study Session";
      studyBtn.className = "btn btn-primary";
    }
  }

  function updateTimerText() {
    if (!state.settings.studyModeActive || !state.settings.studyEndTime) return;
    const remaining = state.settings.studyEndTime - Date.now();
    if (remaining <= 0) {
      loadState();
      return;
    }
    timerDisplay.textContent = formatCountdown(remaining);
  }

  function loadState() {
    chrome.runtime.sendMessage({ type: "GET_STATE" }, (res) => {
      if (res && res.ok) {
        state = { settings: res.settings, stats: res.stats };
        customMins.value = state.settings.studyDurationMinutes || 25;
        syncPresetHighlight(Number(customMins.value));
        render();
      }
    });
  }

  function syncPresetHighlight(mins) {
    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.mins) === mins);
    });
  }

  function updateSetting(patch) {
    chrome.runtime.sendMessage({ type: "UPDATE_SETTINGS", patch }, (res) => {
      if (res && res.ok) {
        state = { settings: res.settings, stats: res.stats };
        render();
      }
    });
  }

  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mins = Number(btn.dataset.mins);
      customMins.value = mins;
      syncPresetHighlight(mins);
      render();
    });
  });

  customMins.addEventListener("input", () => {
    const mins = Math.max(1, Math.min(240, Number(customMins.value) || 25));
    syncPresetHighlight(mins);
    render();
  });

  studyBtn.addEventListener("click", () => {
    if (state.settings.studyModeActive) {
      chrome.runtime.sendMessage({ type: "STOP_STUDY" }, (res) => {
        if (res && res.ok) {
          state = { settings: res.settings, stats: res.stats };
          render();
        }
      });
    } else {
      const mins = Math.max(1, Math.min(240, Number(customMins.value) || 25));
      chrome.runtime.sendMessage({ type: "START_STUDY", minutes: mins }, (res) => {
        if (res && res.ok) {
          state = { settings: res.settings, stats: res.stats };
          render();
        }
      });
    }
  });

  optAds.addEventListener("change", () => updateSetting({ adBlockerEnabled: optAds.checked }));
  optShorts.addEventListener("change", () => updateSetting({ ytHideShorts: optShorts.checked }));
  optSidebar.addEventListener("change", () => updateSetting({ ytHideSidebar: optSidebar.checked }));
  optHome.addEventListener("change", () => updateSetting({ ytHideHomeFeed: optHome.checked }));

  readerBtn.addEventListener("click", async () => {
    notice.textContent = "";
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url || !tab.url.startsWith("http")) {
      notice.textContent = "Clean Reader works on normal web articles.";
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_READER_MODE" }, (res) => {
      if (chrome.runtime.lastError || !res) {
        notice.textContent = "Open a study article or refresh the page to use Reader.";
      } else {
        window.close();
      }
    });
  });

  hubBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("src/pages/dashboard.html") });
  });

  loadState();
  tickInterval = setInterval(updateTimerText, 500);
  window.addEventListener("unload", () => clearInterval(tickInterval));
})();
