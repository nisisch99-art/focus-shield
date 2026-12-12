/* global chrome, FocusConfig */
(function () {
  "use strict";

  let state = {
    settings: { ...FocusConfig.DEFAULT_SETTINGS },
    stats: FocusConfig.createDefaultStats()
  };

  function send(msg) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(msg, (res) => resolve(res || { ok: false }));
    });
  }

  function renderChips(containerId, items, onRemove) {
    const container = document.getElementById(containerId);
    container.innerHTML = "";
    items.forEach((domain) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      const label = document.createElement("span");
      label.textContent = domain;
      const rm = document.createElement("button");
      rm.textContent = "×";
      rm.title = `Remove ${domain}`;
      rm.addEventListener("click", () => onRemove(domain));
      chip.append(label, rm);
      container.appendChild(chip);
    });
  }

  function renderNotes(notes) {
    const list = document.getElementById("notes-list");
    list.innerHTML = "";
    (notes || []).forEach((n, idx) => {
      const item = document.createElement("div");
      item.className = "note-item";
      const meta = document.createElement("div");
      meta.className = "note-meta";
      const dateSpan = document.createElement("span");
      dateSpan.textContent = n.createdAt || "";
      const delBtn = document.createElement("button");
      delBtn.textContent = "Delete";
      delBtn.style.cssText =
        "background:none;border:none;color:#fca5a5;cursor:pointer;font-size:11px;padding:0;";
      delBtn.addEventListener("click", async () => {
        const next = state.stats.lectureNotes.filter((_, i) => i !== idx);
        const res = await send({ type: "SAVE_NOTES", notes: next });
        if (res.ok) {
          state = { settings: res.settings, stats: res.stats };
          renderAll();
        }
      });
      meta.append(dateSpan, delBtn);

      const body = document.createElement("div");
      body.textContent = n.text;
      body.style.whiteSpace = "pre-wrap";
      item.append(meta, body);
      list.appendChild(item);
    });
  }

  function renderAll() {
    const { settings, stats } = state;

    const pill = document.getElementById("hub-status-pill");
    if (settings.studyModeActive) {
      pill.textContent = "Study Lock On";
      pill.classList.remove("idle");
    } else {
      pill.textContent = settings.adBlockerEnabled ? "Shield Ready" : "Ads Unblocked";
      pill.classList.add("idle");
    }

    document.getElementById("ov-today").textContent = `${stats.focusMinutesToday || 0}m`;
    document.getElementById("ov-total").textContent = `${stats.totalFocusMinutes || 0}m`;
    document.getElementById("ov-streak").textContent = `${stats.streakDays || 0}d`;
    document.getElementById("ov-blocks").textContent = String(
      (stats.distractionsBlocked || 0) + (stats.clutterRemoved || 0)
    );

    document.getElementById("set-exam-lock").checked = Boolean(settings.examLockFeeds);
    document.getElementById("set-comments").checked = Boolean(settings.ytHideComments);
    document.getElementById("set-clean").checked = Boolean(settings.webCleanPopups);

    renderChips("blocked-list", settings.blockedDomains || [], async (dom) => {
      const next = (state.settings.blockedDomains || []).filter((d) => d !== dom);
      await patchSettings({ blockedDomains: next });
    });

    renderChips("allowed-list", settings.whitelistDomains || [], async (dom) => {
      const next = (state.settings.whitelistDomains || []).filter((d) => d !== dom);
      await patchSettings({ whitelistDomains: next });
    });

    renderNotes(stats.lectureNotes || []);

    const donateInput = document.getElementById("donate-url-input");
    const donatePreview = document.getElementById("donate-link-preview");
    donateInput.value = settings.donateUrl || "";
    if (settings.donateUrl && /^https?:\/\//i.test(settings.donateUrl)) {
      donatePreview.href = settings.donateUrl;
      donatePreview.style.display = "inline-block";
    } else {
      donatePreview.style.display = "none";
    }
  }

  async function patchSettings(patch) {
    const res = await send({ type: "UPDATE_SETTINGS", patch });
    if (res.ok) {
      state = { settings: res.settings, stats: res.stats };
      renderAll();
    }
  }

  function extractYouTubeEmbed(rawUrl) {
    try {
      const u = new URL(rawUrl.trim());
      const listId = u.searchParams.get("list");
      let videoId = u.searchParams.get("v");
      if (!videoId && u.hostname.includes("youtu.be")) {
        videoId = u.pathname.slice(1).split("/")[0];
      } else if (!videoId && u.pathname.startsWith("/shorts/")) {
        videoId = u.pathname.split("/shorts/")[1]?.split("/")[0];
      }
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        const listPart = listId && /^[a-zA-Z0-9_-]+$/.test(listId) ? `?list=${listId}` : "";
        return `https://www.youtube-nocookie.com/embed/${videoId}${listPart}`;
      }
      if (listId && /^[a-zA-Z0-9_-]+$/.test(listId)) {
        return `https://www.youtube-nocookie.com/embed/videoseries?list=${listId}`;
      }
    } catch {
      return "";
    }
    return "";
  }

  // Tab switching
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  // Presets
  document.getElementById("preset-exam").addEventListener("click", () =>
    patchSettings({
      adBlockerEnabled: true,
      ytHideShorts: true,
      ytHideHomeFeed: true,
      ytHideSidebar: true,
      ytHideComments: true,
      examLockFeeds: true,
      socialHideFeeds: true,
      webCleanPopups: true
    })
  );

  document.getElementById("preset-lecture").addEventListener("click", () =>
    patchSettings({
      adBlockerEnabled: true,
      ytHideShorts: true,
      ytHideHomeFeed: false,
      ytHideSidebar: true,
      ytHideComments: false,
      examLockFeeds: true,
      socialHideFeeds: true,
      webCleanPopups: true
    })
  );

  document.getElementById("preset-light").addEventListener("click", () =>
    patchSettings({
      adBlockerEnabled: true,
      ytHideShorts: true,
      ytHideHomeFeed: false,
      ytHideSidebar: false,
      ytHideComments: false,
      examLockFeeds: false,
      socialHideFeeds: false,
      webCleanPopups: true
    })
  );

  // Toggles
  document.getElementById("set-exam-lock").addEventListener("change", (e) =>
    patchSettings({ examLockFeeds: e.target.checked })
  );
  document.getElementById("set-comments").addEventListener("change", (e) =>
    patchSettings({ ytHideComments: e.target.checked })
  );
  document.getElementById("set-clean").addEventListener("change", (e) =>
    patchSettings({ webCleanPopups: e.target.checked })
  );

  // Lecture Player
  document.getElementById("load-video-btn").addEventListener("click", () => {
    const raw = document.getElementById("yt-url-input").value;
    const embedUrl = extractYouTubeEmbed(raw);
    const iframe = document.getElementById("lecture-iframe");
    const placeholder = document.getElementById("video-placeholder");
    if (!embedUrl) {
      placeholder.textContent = "Please paste a valid YouTube video or playlist link.";
      placeholder.style.display = "flex";
      iframe.style.display = "none";
      return;
    }
    iframe.src = embedUrl;
    iframe.style.display = "block";
    placeholder.style.display = "none";
  });

  // Lecture Notes
  document.getElementById("save-note-btn").addEventListener("click", async () => {
    const textarea = document.getElementById("note-input");
    const text = textarea.value.trim();
    if (!text) return;
    const newNote = {
      text,
      createdAt: new Date().toLocaleString()
    };
    const next = [newNote, ...(state.stats.lectureNotes || [])];
    const res = await send({ type: "SAVE_NOTES", notes: next });
    if (res.ok) {
      textarea.value = "";
      state = { settings: res.settings, stats: res.stats };
      renderAll();
    }
  });

  // Domain Management
  document.getElementById("add-block-btn").addEventListener("click", async () => {
    const input = document.getElementById("add-block-input");
    const dom = FocusConfig.normalizeDomain(input.value);
    if (!dom) return;
    const set = new Set(state.settings.blockedDomains || []);
    set.add(dom);
    input.value = "";
    await patchSettings({ blockedDomains: Array.from(set) });
  });

  document.getElementById("add-allow-btn").addEventListener("click", async () => {
    const input = document.getElementById("add-allow-input");
    const dom = FocusConfig.normalizeDomain(input.value);
    if (!dom) return;
    const set = new Set(state.settings.whitelistDomains || []);
    set.add(dom);
    input.value = "";
    await patchSettings({ whitelistDomains: Array.from(set) });
  });

  // Privacy & Support
  document.getElementById("export-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "focusshield-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("reset-stats-btn").addEventListener("click", async () => {
    const res = await send({ type: "RESET_STATS" });
    if (res.ok) {
      state = { settings: res.settings, stats: res.stats };
      renderAll();
    }
  });

  document.getElementById("save-donate-btn").addEventListener("click", () => {
    const val = document.getElementById("donate-url-input").value.trim();
    patchSettings({ donateUrl: val });
  });

  send({ type: "GET_STATE" }).then((res) => {
    if (res.ok) {
      state = { settings: res.settings, stats: res.stats };
      renderAll();
    }
  });
})();
