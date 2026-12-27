(() => {
  "use strict";

  const config = window.ARDA_SMART_LINKS_CONFIG || { games: {} };
  const gameId = document.body.dataset.game || "";
  const game = config.games[gameId];
  const eventsKey = "arda-smart-links.events.v1";
  const params = new URLSearchParams(window.location.search);
  const source = params.get("src") || "direct";
  const profile = params.get("profile") || "direct:unattributed";
  const campaign = params.get("campaign") || "";

  function deviceClass() {
    const ua = navigator.userAgent || "";
    if (/android/i.test(ua)) return "Android";
    if (/iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iOS";
    return "Desktop";
  }

  function readEvents() {
    try {
      const data = JSON.parse(localStorage.getItem(eventsKey) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (_) {
      return [];
    }
  }

  function record(eventType, extra = {}) {
    const event = {
      schema_version: 1,
      event_id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      event_type: eventType,
      occurred_at: new Date().toISOString(),
      game_id: gameId || "game-hub",
      source_platform: source,
      source_profile: profile,
      campaign,
      device_class: deviceClass(),
      ...extra
    };
    const events = readEvents();
    events.push(event);
    try { localStorage.setItem(eventsKey, JSON.stringify(events.slice(-3000))); } catch (_) { /* private browsing can disable storage */ }
    if (window.ardaGrowthDashboard && typeof window.ardaGrowthDashboard.capture === "function") {
      try { window.ardaGrowthDashboard.capture(event); } catch (_) { /* optional adapter must not block navigation */ }
    }
    window.dispatchEvent(new CustomEvent("arda:smart-link-event", { detail: event }));
    return event;
  }

  function renderSocial() {
    const host = document.querySelector("[data-social-profiles]");
    if (!host || !game) return;
    host.replaceChildren();
    const social = game.social || {};
    const platforms = ["YouTube", "TikTok", "Instagram"];
    let total = 0;
    platforms.forEach((platform) => {
      const profiles = social[platform] || [];
      total += profiles.length;
      if (!profiles.length) return;
      const group = document.createElement("section");
      group.className = "social-group";
      const heading = document.createElement("h3");
      heading.textContent = platform;
      group.append(heading);
      profiles.forEach((item) => {
        const anchor = document.createElement("a");
        anchor.className = "social-link";
        anchor.href = item.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.referrerPolicy = "no-referrer";
        anchor.dataset.socialProfile = item.id;
        anchor.innerHTML = `<span>${escapeHtml(item.label)}</span><span>@${escapeHtml(item.handle)} ↗</span>`;
        anchor.addEventListener("click", () => record("social_profile_click", {
          destination_platform: platform.toLowerCase(), destination_profile: item.id
        }));
        group.append(anchor);
      });
      host.append(group);
    });
    if (!total) {
      const empty = document.createElement("div");
      empty.className = "empty-profiles";
      empty.textContent = "No Chroma Blast social profiles are configured in Zenavory Content Studio yet. This page will show verified profiles after they are added.";
      host.append(empty);
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function setupStoreButtons() {
    if (!game) return;
    const values = { google_play: game.googlePlay, app_store: game.appStore };
    document.querySelectorAll("[data-store]").forEach((button) => {
      const key = button.dataset.store;
      const href = values[key];
      button.disabled = !href;
      button.classList.toggle("is-available", Boolean(href));
      button.setAttribute("aria-label", href ? `Open ${key === "google_play" ? "Google Play" : "App Store"} listing` : `${key === "google_play" ? "Google Play" : "App Store"} listing not verified`);
      if (href) {
        button.addEventListener("click", () => {
          record("store_click", { destination: key, link_type: "store_listing" });
          window.open(href, "_blank", "noopener,noreferrer");
        });
      }
    });
    const note = document.querySelector("[data-store-note]");
    if (note) note.textContent = game.storeNote || "Only verified public store listings are enabled.";
    const device = deviceClass();
    document.documentElement.dataset.device = device.toLowerCase();
    const deviceNote = document.querySelector("[data-device-note]");
    if (deviceNote) {
      deviceNote.textContent = device === "Android" && !game.googlePlay
        ? "Android detected · official Google Play link not verified yet."
        : device === "iOS" && !game.appStore
          ? "iOS detected · an official App Store listing is not verified yet."
          : `${device} detected · choose an available store listing.`;
    }
    const chosen = device === "iOS" ? "app_store" : device === "Android" ? "google_play" : "";
    const recommended = document.querySelector(`[data-store="${chosen}"]`);
    if (recommended && !recommended.disabled) recommended.classList.add("recommended");
  }

  function setupPreview() {
    const button = document.querySelector("[data-play-approved-preview]");
    const host = document.querySelector("[data-preview-host]");
    if (!button || !host || !game || !game.gameplayVideo) return;
    button.addEventListener("click", () => {
      const frame = document.createElement("iframe");
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(game.gameplayVideo.id)}?autoplay=1&rel=0`;
      frame.title = game.gameplayVideo.title;
      frame.loading = "lazy";
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allowFullscreen = true;
      host.replaceChildren(frame);
      record("gameplay_preview_play", { destination: "youtube", media_id: game.gameplayVideo.id });
    }, { once: true });
  }

  function renderScreenshots() {
    const host = document.querySelector("[data-gameplay-images]");
    if (!host || !game || !Array.isArray(game.gameplayImages)) return;
    host.replaceChildren();
    game.gameplayImages.forEach((src, index) => {
      const figure = document.createElement("figure");
      figure.className = "screenshot";
      const image = document.createElement("img");
      image.src = src;
      image.alt = `Chroma Blast gameplay screenshot ${index + 1} from the official Google Play listing`;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      const caption = document.createElement("span");
      caption.textContent = "Official store gameplay preview";
      figure.append(image, caption);
      host.append(figure);
    });
  }

  function renderQr() {
    const host = document.querySelector("[data-qr]");
    if (!host || typeof window.qrcode !== "function") return;
    try {
      const qr = window.qrcode(0, "H");
      qr.addData(window.location.href, "Byte");
      qr.make();
      host.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 3, scalable: true });
      host.setAttribute("aria-label", "QR code for this smart link");
      const caption = document.querySelector("[data-qr-caption]");
      if (caption) caption.textContent = window.location.host === "127.0.0.1:8765"
        ? "Scan to open this page"
        : "Scan to open this tracked game link";
    } catch (_) {
      host.textContent = "QR unavailable";
    }
  }

  function setupMetrics() {
    const panel = document.querySelector("[data-metrics]");
    if (!panel || params.get("metrics") !== "1") return;
    panel.classList.add("visible");
    const counts = panel.querySelector("[data-metric-counts]");
    const values = readEvents().filter((row) => row.game_id === gameId);
    const total = (type) => values.filter((row) => row.event_type === type).length;
    if (counts) counts.textContent = `Page views ${total("page_view")}  ·  Store clicks ${total("store_click")}  ·  Social clicks ${total("social_profile_click")}`;
    panel.querySelector("[data-export-metrics]")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ schema_version: 1, source: "browser-local-storage", installs_confirmed: false, events: values }, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `zenavory-${gameId}-site-metrics.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    });
  }

  function setupCrossPromo() {
    document.querySelectorAll("[data-cross-promo]").forEach((link) => {
      const target = gameId === "chroma-blast" ? "merge-out" : "chroma-blast";
      link.href = `../${target}/`;
      link.addEventListener("click", () => record("cross_promo_click", { destination_game: target }));
    });
  }

  if (game) {
    document.title = `${game.label} · ${window.ARDA_SMART_LINKS_CONFIG.brandName || "Zenavory Games"}`;
    record("page_view", { landing_page: gameId });
    renderSocial();
    setupStoreButtons();
    setupPreview();
    renderScreenshots();
    setupCrossPromo();
    const sourceLabel = document.querySelector("[data-source-label]");
    if (sourceLabel) sourceLabel.textContent = `Link source · ${source} / ${profile}`;
  }

  renderQr();
  setupMetrics();
})();
