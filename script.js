(() => {
  "use strict";

  /* ============ PENGATURAN ============ */
  const CONFIG = {
    // Isi ini agar daftar lagu terdeteksi otomatis dari repo GitHub.
    // Jika dikosongkan, website memakai file songs.json.
    github: { user: "ellzxn", repo: "zedexenmultimedia", branch: "main" },

    // Urutan dan nama folder. Folder lain tetap muncul otomatis.
    folders: {
      kp:   { short: "KP",   name: "Kidung Pujian (KP)" },
      nki:  { short: "NKI",  name: "Nyanyian Kemenangan Iman (NKI)" },
      lagu: { short: "Lagu", name: "Lagu" }
    },

    manifest: "songs.json"
  };

  const SECTION_LABELS = {
    intro: "Intro",
    verse: "Verse",
    prechorus: "Pre-Chorus",
    chorus: "Chorus",
    bridge: "Bridge",
    outro: "Outro"
  };
  // Bagian ini tidak ditampilkan di lirik jika kosong, tapi tetap ikut saat disalin
  const HIDDEN_WHEN_EMPTY = new Set(["intro", "outro"]);
  const ALIASES = { bait: "verse", reff: "chorus", refrein: "chorus", prereff: "prechorus", jembatan: "bridge" };

  /* ============ STATE ============ */
  const state = { songs: [], q: "", folder: "", tag: "", ready: false };
  const $ = (s) => document.querySelector(s);
  const el = {
    list: $("#list-view"), song: $("#song-view"),
    search: $("#search"), folders: $("#folders"), tags: $("#tags"),
    count: $("#count"), results: $("#results"),
    copyAll: $("#copy-all"), player: $("#song-player"), nav: $("#song-nav"), title: $("#song-title"), meta: $("#song-meta"), body: $("#song-body")
  };

  // Huruf kecil, tanpa aksen, tanda baca jadi spasi: "KP.1" dan "kp 1" sama
  const norm = (s) =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  const compact = (s) => norm(s).replace(/ /g, "");

  /* ============ DAFTAR LAGU ============ */
  async function discoverPaths() {
    const g = CONFIG.github;
    if (g.user && g.repo) {
      try {
        const r = await fetch(`https://api.github.com/repos/${g.user}/${g.repo}/git/trees/${g.branch}?recursive=1`);
        if (r.ok) {
          const d = await r.json();
          return d.tree
            .filter((t) => t.type === "blob" && /^[^/.][^/]*\/[^/]+\.txt$/i.test(t.path))
            .map((t) => t.path);
        }
      } catch (e) { /* lanjut ke songs.json */ }
    }
    const r = await fetch(CONFIG.manifest);
    if (!r.ok) throw new Error("Daftar lagu tidak ditemukan");
    return r.json();
  }

  function defaultTitle(file) {
    const m = file.match(/^([a-z]+)\.(\d+)$/i);
    if (m) return `${m[1].toUpperCase()} ${m[2]}`;
    const t = file.replace(/[-_]+/g, " ");
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function makeSong(path) {
    const [folder, ...rest] = path.split("/");
    const file = rest.join("/").replace(/\.txt$/i, "");
    return {
      path, folder: folder.toLowerCase(), file,
      title: defaultTitle(file), tags: [], link: "", lyrics: "",
      sections: null, loaded: false, failed: false, pending: null
    };
  }

  function folderOrder(key) {
    const i = Object.keys(CONFIG.folders).indexOf(key);
    return i === -1 ? 999 : i;
  }
  const folderShort = (k) => (CONFIG.folders[k] && CONFIG.folders[k].short) || k.toUpperCase();
  const folderName = (k) => (CONFIG.folders[k] && CONFIG.folders[k].name) || k.toUpperCase();

  /* ============ PARSER TEKS LAGU ============ */
  function parseSong(song, raw) {
    const lines = raw.replace(/\r/g, "").split("\n");
    const sections = [];
    const loose = [];
    let cur = null;

    for (const line of lines) {
      const head = line.match(/^\s*==\s*(.+?)\s*==\s*$/);
      if (head) {
        const m = head[1].trim().match(/^(.*?)\s*(\d+)?$/);
        const rawBase = m[1];
        let base = rawBase.toLowerCase().replace(/[\s\-_]/g, "");
        base = ALIASES[base] || base;
        cur = { base, rawBase, num: m[2] || "", lines: [] };
        sections.push(cur);
        continue;
      }
      if (cur) { cur.lines.push(line); continue; }

      const meta = line.match(/^\s*(judul|title|tag|tags|link|video)\s*:\s*(.*)$/i);
      if (meta) {
        const key = meta[1].toLowerCase();
        if (key === "judul" || key === "title") { if (meta[2].trim()) song.title = meta[2].trim(); }
        else if (key === "link" || key === "video") song.link = meta[2].trim();
        else song.tags = meta[2].split(",").map((t) => t.trim().toLowerCase().replace(/^#/, "")).filter(Boolean);
      } else loose.push(line);
    }

    if (!sections.length && loose.join("").trim()) {
      sections.push({ base: "", rawBase: "", num: "", lines: loose });
    }

    const total = {};
    sections.forEach((s) => { total[s.base] = (total[s.base] || 0) + 1; });
    const seen = {};
    sections.forEach((s) => {
      const name = SECTION_LABELS[s.base] || (s.rawBase.charAt(0).toUpperCase() + s.rawBase.slice(1));
      let n = s.num;
      if (!n && total[s.base] > 1) { seen[s.base] = (seen[s.base] || 0) + 1; n = seen[s.base]; }
      s.label = name ? (n ? `${name} ${n}` : name) : "";
      s.text = s.lines.join("\n").trim();
      delete s.lines;
    });

    song.sections = sections;
    song.lyrics = norm(sections.map((s) => s.text).join(" "));
    song.loaded = true;
  }

  function loadSong(song) {
    if (song.loaded || song.failed) return Promise.resolve(song);
    if (song.pending) return song.pending;
    song.pending = fetch(encodeURI(song.path))
      .then((r) => { if (!r.ok) throw new Error(); return r.text(); })
      .then((t) => parseSong(song, t))
      .catch(() => { song.failed = true; })
      .then(() => song);
    return song.pending;
  }

  async function loadAllInBackground() {
    const queue = state.songs.filter((s) => !s.loaded && !s.failed);
    const worker = async () => {
      while (queue.length) { await loadSong(queue.shift()); renderListSoon(); }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    renderListSoon();
  }

  /* ============ TAMPILAN DAFTAR ============ */
  let timer = null;
  function renderListSoon() {
    if (timer) return;
    timer = setTimeout(() => { timer = null; renderList(); }, 150);
  }

  function chip(label, pressed, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = label;
    b.setAttribute("aria-pressed", String(pressed));
    b.addEventListener("click", onClick);
    return b;
  }

  function renderChips() {
    const folders = [...new Set(state.songs.map((s) => s.folder))]
      .sort((a, b) => folderOrder(a) - folderOrder(b) || a.localeCompare(b));
    el.folders.replaceChildren(
      chip("Semua", state.folder === "", () => { state.folder = ""; renderList(); }),
      ...folders.map((f) => chip(folderShort(f), state.folder === f, () => {
        state.folder = state.folder === f ? "" : f; renderList();
      }))
    );

    const tags = [...new Set(state.songs.flatMap((s) => s.tags))].sort((a, b) => a.localeCompare(b));
    el.tags.replaceChildren(
      ...tags.map((t) => chip("#" + t, state.tag === t, () => {
        state.tag = state.tag === t ? "" : t; renderList();
      }))
    );
  }

  function matches(song, tokens) {
    if (state.folder && song.folder !== state.folder) return false;
    if (state.tag && !song.tags.includes(state.tag)) return false;
    if (!tokens.length) return true;
    const head = norm(`${song.title} ${song.folder} ${song.file} ${song.tags.join(" ")}`);
    const hay = head + " " + song.lyrics;
    const joined = head.replace(/ /g, "");
    return tokens.every((t) => hay.includes(t) || joined.includes(t));
  }

  // Nomor yang cocok persis tampil paling atas (kp1 -> KP 1 sebelum KP 10)
  function rank(song, query) {
    const keys = [compact(song.file), compact(song.title)];
    if (keys.some((k) => k === query)) return 0;
    if (keys.some((k) => k.startsWith(query))) return 1;
    return 2;
  }

  function renderList() {
    if (!state.ready) return;
    renderChips();
    const tokens = norm(state.q).split(" ").filter(Boolean);
    const found = state.songs.filter((s) => matches(s, tokens));
    if (tokens.length) {
      const q = tokens.join("");
      found.sort((a, b) => rank(a, q) - rank(b, q));
    }

    el.count.textContent = found.length
      ? `${found.length} lagu`
      : "Lagu tidak ditemukan. Coba kata kunci lain.";

    const frag = document.createDocumentFragment();
    found.forEach((song) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "#" + encodeURIComponent(song.path);

      const info = document.createElement("span");
      const name = document.createElement("span");
      name.className = "song-name";
      name.textContent = song.title;
      info.append(name);
      if (song.tags.length) {
        const tg = document.createElement("span");
        tg.className = "song-tags";
        tg.textContent = song.tags.map((t) => "#" + t).join(" ");
        info.append(tg);
      }
      a.append(info);
      li.append(a);
      frag.append(li);
    });
    el.results.replaceChildren(frag);
  }

  /* ============ TAMPILAN LAGU ============ */
  async function showSong(song) {
    currentSong = song;
    el.list.hidden = true;
    el.song.hidden = false;
    el.copyAll.hidden = true;
    el.nav.replaceChildren();
    clearPlayer();
    el.title.textContent = song.title;
    el.meta.replaceChildren();
    el.body.replaceChildren();
    document.title = `${song.title} - Zedexen Multimedia`;
    window.scrollTo(0, 0);

    await loadSong(song);
    if (el.song.hidden || decodeURIComponent(location.hash.slice(1)) !== song.path) return;

    el.title.textContent = song.title;
    el.meta.replaceChildren();
    if (song.tags.length) {
      const tg = document.createElement("span");
      tg.className = "song-tags";
      tg.textContent = song.tags.map((t) => "#" + t).join(" ");
      el.meta.append(tg);
    }

    renderNav(song);
    renderPlayer(song);

    if (song.failed) {
      const p = document.createElement("p");
      p.textContent = "File lagu tidak bisa dimuat.";
      el.body.replaceChildren(p);
      return;
    }

    const frag = document.createDocumentFragment();
    song.sections.forEach((s) => {
      if (HIDDEN_WHEN_EMPTY.has(s.base) && !s.text) return;
      const box = document.createElement("section");
      box.className = "section" + (s.base === "chorus" ? " chorus" : "");
      if (s.label || s.text) {
        const head = document.createElement("div");
        head.className = "section-head";
        const h = document.createElement("h2");
        h.textContent = s.label;
        h.hidden = !s.label;
        head.append(h);
        if (s.text) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn small";
          b.textContent = "Salin";
          b.setAttribute("aria-label", `Salin ${s.label || "lirik"}`);
          b.addEventListener("click", () => copyText(sectionText(s), b, "Salin"));
          head.append(b);
        }
        box.append(head);
      }
      if (s.text) {
        const p = document.createElement("p");
        p.textContent = s.text;
        box.append(p);
      }
      frag.append(box);
    });
    el.body.replaceChildren(frag);
    el.copyAll.hidden = false;
  }

  /* ============ LAGU SEBELUMNYA / BERIKUTNYA ============ */
  function renderNav(song) {
    const same = state.songs.filter((s) => s.folder === song.folder);
    const i = same.indexOf(song);
    const prev = same[i - 1];
    const next = same[i + 1];
    if (!prev && !next) { el.nav.replaceChildren(); return; }

    const make = (s, label, cls) => {
      if (!s) return document.createElement("span");
      const a = document.createElement("a");
      a.className = "nav-link " + cls;
      a.href = "#" + encodeURIComponent(s.path);
      const l = document.createElement("span");
      l.className = "nav-label";
      l.textContent = label;
      const t = document.createElement("span");
      t.className = "nav-title";
      t.textContent = s.title;
      a.append(l, t);
      return a;
    };
    el.nav.replaceChildren(make(prev, "Sebelumnya", "prev"), make(next, "Berikutnya", "next"));
  }

  /* ============ VIDEO ============ */
  function startSeconds(v) {
    if (!v) return 0;
    if (/^\d+$/.test(v)) return +v;
    const m = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }

  function parseVideo(link) {
    let u;
    try { u = new URL(/^https?:\/\//i.test(link) ? link : "https://" + link); } catch (e) { return null; }
    const host = u.hostname.replace(/^(www|m|music)\./, "");
    const parts = u.pathname.split("/").filter(Boolean);
    const ytId = (id) => (/^[\w-]{11}$/.test(id || "") ? id : "");

    let id = "";
    if (host === "youtu.be") id = ytId(parts[0]);
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (parts[0] === "watch") id = ytId(u.searchParams.get("v"));
      else if (["embed", "shorts", "live", "v"].includes(parts[0])) id = ytId(parts[1]);
    }
    if (id) {
      const t = startSeconds(u.searchParams.get("t") || u.searchParams.get("start"));
      return { kind: "youtube", id, start: t };
    }
    if (host === "vimeo.com" && /^\d+$/.test(parts[parts.length - 1] || "")) {
      return { kind: "iframe", src: `https://player.vimeo.com/video/${parts[parts.length - 1]}` };
    }
    if (/\.(mp4|webm|ogg|m4v|mov)$/i.test(u.pathname)) return { kind: "file", src: u.href };
    return { kind: "link", src: u.href };
  }

  let ytPlayer = null;
  let ytTimer = null;
  let playerToken = 0;
  let apiPromise = null;

  function clearPlayer() {
    playerToken++;
    clearInterval(ytTimer);
    ytTimer = null;
    if (ytPlayer) {
      try { ytPlayer.destroy(); } catch (e) { /* abaikan */ }
      ytPlayer = null;
    }
    el.player.replaceChildren();
  }

  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (!apiPromise) {
      apiPromise = new Promise((resolve, reject) => {
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(); };
        const sc = document.createElement("script");
        sc.src = "https://www.youtube.com/iframe_api";
        sc.onerror = () => { apiPromise = null; reject(new Error("api")); };
        document.head.append(sc);
      });
    }
    return apiPromise;
  }

  const fmtTime = (sec) => {
    const t = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const pad = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${pad(m)}:${pad(t % 60)}` : `${m}:${pad(t % 60)}`;
  };

  const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/></svg>';
  const SKIP = 10;

  function make(tag, cls) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    return n;
  }

  function renderYouTube(v) {
    const token = playerToken;

    const box = make("div", "player yt");
    box.dataset.state = "idle";

    const screen = make("div", "player-screen");
    const target = make("div");
    const tap = make("div", "player-tap");
    tap.tabIndex = 0;
    tap.setAttribute("role", "button");
    tap.setAttribute("aria-label", "Putar atau jeda video. Ketuk dua kali di kiri untuk mundur 10 detik, di kanan untuk maju 10 detik");
    const hintL = make("span", "player-hint left");
    const hintR = make("span", "player-hint right");
    const bigIcon = make("span", "player-icon");
    bigIcon.innerHTML = ICON_PLAY;
    tap.append(hintL, hintR, bigIcon);
    screen.append(target, tap);

    const info = make("div", "player-info");
    info.hidden = true;
    const titleEl = make("span", "player-title");
    const chanEl = make("span", "player-channel");
    info.append(titleEl, chanEl);

    const bar = make("div", "player-bar");
    const btn = make("button", "player-btn");
    btn.type = "button";
    btn.setAttribute("aria-label", "Putar atau jeda");
    btn.innerHTML = `<span class="ico-play">${ICON_PLAY}</span><span class="ico-pause">${ICON_PAUSE}</span>`;
    const prog = make("div", "player-progress");
    const fill = make("div", "player-fill");
    prog.append(fill);
    const timeEl = make("span", "player-time");
    timeEl.textContent = "0:00 / 0:00";
    bar.append(btn, prog, timeEl);

    box.append(screen, info, bar);
    el.player.append(box);

    let ready = false;
    let gotInfo = false;
    const live = () => token === playerToken && ready && ytPlayer;

    const setState = (code) => {
      box.dataset.state = code === 1 || code === 3 ? "playing" : code === 2 ? "paused" : "idle";
    };

    const updateInfo = () => {
      try {
        const d = ytPlayer.getVideoData();
        if (d && d.title) {
          titleEl.textContent = d.title;
          chanEl.textContent = d.author || "";
          info.hidden = false;
          gotInfo = true;
        }
      } catch (e) { /* coba lagi di tick berikutnya */ }
    };

    const tick = () => {
      if (!live()) return;
      const d = ytPlayer.getDuration() || 0;
      const t = ytPlayer.getCurrentTime() || 0;
      fill.style.width = d ? Math.min(100, (t / d) * 100) + "%" : "0%";
      timeEl.textContent = `${fmtTime(t)} / ${fmtTime(d)}`;
      if (!gotInfo) updateInfo();
    };

    const showError = () => {
      ready = false;
      box.dataset.state = "error";
      info.hidden = false;
      titleEl.textContent = "Video tidak bisa diputar di sini.";
      chanEl.replaceChildren();
      const a = make("a", "player-link");
      a.href = `https://www.youtube.com/watch?v=${v.id}`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Buka di YouTube";
      chanEl.append(a);
    };

    const toggle = () => {
      if (!live()) return;
      const st = ytPlayer.getPlayerState();
      if (st === 1 || st === 3) ytPlayer.pauseVideo();
      else ytPlayer.playVideo();
    };

    // petunjuk +10 / -10 detik (menumpuk jika diketuk berulang)
    let hintTimer = null;
    let hintDir = 0;
    let hintTotal = 0;
    let hintAt = 0;
    const showHint = (dir) => {
      const now = Date.now();
      if (dir !== hintDir || now - hintAt > 800) hintTotal = 0;
      hintTotal += SKIP;
      hintDir = dir;
      hintAt = now;
      hintL.classList.remove("show");
      hintR.classList.remove("show");
      const h = dir > 0 ? hintR : hintL;
      h.textContent = `${dir > 0 ? "+" : "-"}${hintTotal} detik`;
      h.classList.add("show");
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => h.classList.remove("show"), 800);
    };

    const skip = (dir) => {
      if (!live()) return;
      const st = ytPlayer.getPlayerState();
      if (st !== 1 && st !== 2 && st !== 3) return;
      const d = ytPlayer.getDuration() || Infinity;
      ytPlayer.seekTo(Math.min(d, Math.max(0, ytPlayer.getCurrentTime() + dir * SKIP)), true);
      tick();
      showHint(dir);
    };

    // ketuk sekali = putar/jeda, ketuk dua kali = lompat 10 detik
    let lastTap = 0;
    let tapTimer = null;
    tap.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const now = Date.now();
      const r = tap.getBoundingClientRect();
      const dir = e.clientX - r.left > r.width / 2 ? 1 : -1;
      if (now - lastTap < 300) {
        clearTimeout(tapTimer);
        tapTimer = null;
        lastTap = now;
        skip(dir);
      } else {
        lastTap = now;
        tapTimer = setTimeout(() => { tapTimer = null; if (token === playerToken) toggle(); }, 300);
      }
    });

    tap.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); skip(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); skip(-1); }
    });

    btn.addEventListener("click", toggle);

    const seekFromPointer = (e) => {
      if (!live()) return;
      const d = ytPlayer.getDuration() || 0;
      if (!d) return;
      const r = prog.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      ytPlayer.seekTo(ratio * d, true);
      tick();
    };
    prog.addEventListener("pointerdown", (e) => { prog.setPointerCapture(e.pointerId); seekFromPointer(e); });
    prog.addEventListener("pointermove", (e) => { if (e.buttons) seekFromPointer(e); });

    loadYouTubeApi()
      .then(() => {
        if (token !== playerToken) return;
        ytPlayer = new window.YT.Player(target, {
          videoId: v.id,
          host: "https://www.youtube-nocookie.com",
          playerVars: {
            controls: 0, rel: 0, modestbranding: 1, iv_load_policy: 3,
            disablekb: 1, fs: 0, playsinline: 1, start: v.start || 0
          },
          events: {
            onReady: () => { if (token !== playerToken) return; ready = true; updateInfo(); tick(); },
            onStateChange: (e) => { if (token !== playerToken) return; setState(e.data); tick(); },
            onError: () => { if (token === playerToken) showError(); }
          }
        });
        ytTimer = setInterval(tick, 250);
      })
      .catch(() => { if (token === playerToken) showError(); });
  }

  function renderPlayer(song) {
    clearPlayer();
    const v = song.link ? parseVideo(song.link) : null;
    if (!v) return;

    if (v.kind === "youtube") { renderYouTube(v); return; }

    if (v.kind === "link") {
      const a = document.createElement("a");
      a.className = "player-link";
      a.href = v.src;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Buka video";
      el.player.append(a);
      return;
    }

    const box = document.createElement("div");
    box.className = "player";
    if (v.kind === "iframe") {
      const f = document.createElement("iframe");
      f.src = v.src;
      f.title = `Video ${song.title}`;
      f.loading = "lazy";
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      box.append(f);
    } else {
      const m = document.createElement("video");
      m.src = v.src;
      m.controls = true;
      m.preload = "metadata";
      m.playsInline = true;
      box.append(m);
    }
    el.player.append(box);
  }

  /* ============ SALIN ============ */
  let currentSong = null;

  const sectionText = (s) => [s.label, s.text].filter(Boolean).join("\n");
  const songText = (song) => song.sections.map(sectionText).join("\n\n");

  async function copyText(text, btn, idleLabel) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      try { ok = document.execCommand("copy"); } catch (e2) { /* gagal */ }
      ta.remove();
    }
    btn.textContent = ok ? "Tersalin" : "Gagal menyalin";
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = idleLabel; }, 1800);
  }

  el.copyAll.addEventListener("click", () => {
    if (currentSong && currentSong.loaded) copyText(songText(currentSong), el.copyAll, "Salin semua");
  });

  function showList() {
    clearPlayer();
    el.song.hidden = true;
    el.list.hidden = false;
    document.title = "Zedexen Multimedia";
  }

  /* ============ ROUTER ============ */
  function route() {
    if (!state.ready) return;
    const path = decodeURIComponent(location.hash.slice(1));
    const song = state.songs.find((s) => s.path === path);
    if (song) showSong(song);
    else showList();
  }

  /* ============ MULAI ============ */
  el.search.addEventListener("input", () => { state.q = el.search.value; renderList(); });
  window.addEventListener("hashchange", route);

  (async () => {
    el.count.textContent = "Memuat lagu...";
    try {
      const paths = await discoverPaths();
      state.songs = paths.map(makeSong).sort((a, b) =>
        folderOrder(a.folder) - folderOrder(b.folder) ||
        a.folder.localeCompare(b.folder) ||
        a.file.localeCompare(b.file, undefined, { numeric: true })
      );
      state.ready = true;
      renderList();
      route();
      loadAllInBackground();
    } catch (e) {
      el.count.textContent =
        "Daftar lagu tidak bisa dimuat. Buka website lewat GitHub Pages atau server lokal, bukan langsung dari file.";
    }
  })();
})();
