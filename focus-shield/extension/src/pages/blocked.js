/* global chrome */
(function () {
  "use strict";

  const QUOTES = [
    "25 focused minutes beats 3 distracted hours.",
    "One chapter finished today is stress saved before exams.",
    "Short-form feeds are engineered to steal your attention. Take it back.",
    "Stay with the hard problem for 5 more minutes—that is where learning happens."
  ];

  const params = new URLSearchParams(location.search);
  const site = params.get("site") || "this distraction";
  const ytId = params.get("yt") || "";

  document.getElementById("blocked-site").textContent = site;
  document.getElementById("quote").textContent =
    QUOTES[Math.floor(Math.random() * QUOTES.length)];

  const timerWrap = document.getElementById("timer-wrap");
  const remainingEl = document.getElementById("remaining-time");
  const normalWatchBtn = document.getElementById("normal-watch-btn");
  const holdUnlockBtn = document.getElementById("hold-unlock-btn");
  const holdNote = document.getElementById("hold-note");

  chrome.runtime.sendMessage({ type: "RECORD_BLOCK", count: 1 }).catch(() => {});

  let studyEndTime = null;
  let holdTimer = null;

  function renderCountdown() {
    if (!studyEndTime) return;
    const ms = Math.max(0, studyEndTime - Date.now());
    if (ms === 0) {
      timerWrap.style.display = "none";
      holdUnlockBtn.style.display = "none";
      return;
    }
    const sec = Math.ceil(ms / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    remainingEl.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")} remaining`;
  }

  chrome.runtime.sendMessage({ type: "GET_STATE" }, (res) => {
    if (!res || !res.ok) return;
    const { settings } = res;
    if (settings.studyModeActive && settings.studyEndTime) {
      studyEndTime = settings.studyEndTime;
      timerWrap.style.display = "block";
      holdUnlockBtn.style.display = "inline-block";
      renderCountdown();
      setInterval(renderCountdown, 1000);
    } else if (ytId && /^[a-zA-Z0-9_-]{6,20}$/.test(ytId)) {
      normalWatchBtn.style.display = "inline-block";
      normalWatchBtn.addEventListener("click", () => {
        location.href = `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`;
      });
    }
  });

  document.getElementById("open-hub-btn").addEventListener("click", () => {
    location.href = chrome.runtime.getURL("src/pages/dashboard.html");
  });

  document.getElementById("yt-search-btn").addEventListener("click", () => {
    location.href = "https://www.youtube.com/results?search_query=study+lecture";
  });

  const startHold = () => {
    holdNote.textContent = "Keep holding for 3 seconds to unlock...";
    holdTimer = setTimeout(() => {
      chrome.runtime.sendMessage({ type: "STOP_STUDY" }, () => {
        holdNote.textContent = "Study Mode ended. Stay intentional!";
        timerWrap.style.display = "none";
        holdUnlockBtn.style.display = "none";
      });
    }, 3000);
  };

  const cancelHold = () => {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
      holdNote.textContent = "Nice restraint—staying in Study Mode.";
    }
  };

  holdUnlockBtn.addEventListener("mousedown", startHold);
  holdUnlockBtn.addEventListener("touchstart", startHold);
  holdUnlockBtn.addEventListener("mouseup", cancelHold);
  holdUnlockBtn.addEventListener("mouseleave", cancelHold);
  holdUnlockBtn.addEventListener("touchend", cancelHold);
})();
