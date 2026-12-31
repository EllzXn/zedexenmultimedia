(() => {
  "use strict";

  const CONFIG = {
    // Kosongkan user dan repo untuk memakai songs.json
    github: { user: "ellzxn", repo: "zedexenmultimedia", branch: "main" },

    // Urutan dan nama tombol folder
    folders: { kp: "KP", nki: "NKI", lagu: "Lagu" },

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
  // Disembunyikan di lirik jika kosong, tetap ikut tersalin
  const HIDDEN_WHEN_EMPTY = new Set(["intro", "outro"]);
  const ALIASES = { bait: "verse", reff: "chorus", refrein: "chorus", prereff: "prechorus", jembatan: "bridge" };

  const state = { songs: [], q: "", folder: "", tag: "", ready: false };
  const $ = (s) => document.querySelector(s);
  const el = {
    list: $("#list-view"), song: $("#song-view"),
    search: $("#search"), folders: $("#folders"), tags: $("#tags"),
    count: $("#count"), results: $("#results"),
    copyAll: $("#copy-all"), clear: $("#search-clear"), player: $("#song-player"), nav: $("#song-nav"), title: $("#song-title"), meta: $("#song-meta"), body: $("#song-body")
  };

  // "KP.1" dan "kp 1" dianggap sama
  const norm = (s) =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  const compact = (s) => norm(s).replace(/ /g, "");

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
      } catch (e) {}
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
      title: defaultTitle(file), tags: [], link: "", preview: "", lyrics: "",
      sections: null, loaded: false, failed: false, pending: null
    };
  }

  function folderOrder(key) {
    const i = Object.keys(CONFIG.folders).indexOf(key);
    return i === -1 ? 999 : i;
  }
  const folderLabel = (k) => CONFIG.folders[k] || k.toUpperCase();

  // Catatan: /teks/ atau {teks}. Garis miring harus diapit spasi, jadi "dan/atau" aman
  const NOTE = /(^|\s)(?:\/([^/]+)\/|\{([^}]+)\})(?=\s|$)/g;

  function splitNote(line) {
    const notes = [];
    const text = line.replace(NOTE, (m, pre, a, b) => { notes.push((a || b).trim()); return pre; });
    return { text: text.trim(), note: notes.join(" ") };
  }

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
      const rows = s.lines.map(splitNote);
      while (rows.length && !rows[0].text && !rows[0].note) rows.shift();
      while (rows.length && !rows[rows.length - 1].text && !rows[rows.length - 1].note) rows.pop();
      s.lines = rows;
      s.text = rows.filter((r) => r.text || !r.note).map((r) => r.text).join("\n");
    });

    // Pratinjau: baris pertama chorus, atau bait pertama jika tidak ada chorus
    const pick =
      sections.find((s) => s.base === "chorus" && s.text) ||
      sections.find((s) => s.text && !HIDDEN_WHEN_EMPTY.has(s.base));
    song.preview = pick ? (pick.text.split("\n").find((l) => l.trim()) || "").trim() : "";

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
      ...folders.map((f) => chip(folderLabel(f), state.folder === f, () => {
        state.folder = state.folder === f ? "" : f; renderList();
      }))
    );

    const tags = [...new Set(state.songs.flatMap((s) => s.tags))].sort((a, b) => a.localeCompare(b));
    const scrolled = el.tags.scrollLeft;
    el.tags.replaceChildren(
      ...tags.map((t) => chip("#" + t, state.tag === t, () => {
        state.tag = state.tag === t ? "" : t; renderList();
      }))
    );
    el.tags.scrollLeft = scrolled;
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
      if (song.preview) {
        const pv = document.createElement("span");
        pv.className = "song-preview";
        pv.textContent = song.preview;
        info.append(pv);
      }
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

  async function showSong(song) {
    currentSong = song;
    el.list.hidden = true;
    el.song.hidden = false;
    el.copyAll.hidden = true;
    el.nav.replaceChildren();
    el.player.replaceChildren();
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
      if (HIDDEN_WHEN_EMPTY.has(s.base) && !s.lines.length) return;
      const box = document.createElement("section");
      box.className = "section";
      if (s.label || s.lines.length) {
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
      if (s.lines.length) {
        const p = document.createElement("p");
        s.lines.forEach((l, i) => {
          if (i) p.append("\n");
          if (l.text) p.append(l.text);
          if (l.note) {
            if (l.text) p.append(" ");
            const n = document.createElement("span");
            n.className = "lyric-note" + (l.text ? "" : " alone");
            n.textContent = l.note;
            p.append(n);
          }
        });
        box.append(p);
      }
      frag.append(box);
    });
    el.body.replaceChildren(frag);
    el.copyAll.hidden = false;
  }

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
      return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}?rel=0${t ? "&start=" + t : ""}` };
    }
    if (host === "vimeo.com" && /^\d+$/.test(parts[parts.length - 1] || "")) {
      return { kind: "iframe", src: `https://player.vimeo.com/video/${parts[parts.length - 1]}` };
    }
    if (/\.(mp4|webm|ogg|m4v|mov)$/i.test(u.pathname)) return { kind: "file", src: u.href };
    return { kind: "link", src: u.href };
  }

  function renderPlayer(song) {
    el.player.replaceChildren();
    const v = song.link ? parseVideo(song.link) : null;
    if (!v) return;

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
      try { ok = document.execCommand("copy"); } catch (e2) {}
      ta.remove();
    }
    btn.textContent = ok ? "Tersalin" : "Gagal menyalin";
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = idleLabel; }, 1800);
  }

  el.copyAll.addEventListener("click", () => {
    if (currentSong && currentSong.loaded) copyText(songText(currentSong), el.copyAll, "Salin lirik");
  });

  function showList() {
    el.player.replaceChildren();
    el.song.hidden = true;
    el.list.hidden = false;
    document.title = "Zedexen Multimedia";
  }

  function route() {
    if (!state.ready) return;
    const path = decodeURIComponent(location.hash.slice(1));
    const song = state.songs.find((s) => s.path === path);
    if (song) showSong(song);
    else showList();
  }

  el.search.addEventListener("input", () => {
    state.q = el.search.value;
    el.clear.hidden = !el.search.value;
    renderList();
  });
  el.clear.addEventListener("click", () => {
    el.search.value = "";
    state.q = "";
    el.clear.hidden = true;
    renderList();
    el.search.focus();
  });
  window.addEventListener("hashchange", route);

  el.tags.addEventListener("wheel", (e) => {
    if (el.tags.scrollWidth <= el.tags.clientWidth || e.deltaX) return;
    e.preventDefault();
    el.tags.scrollLeft += e.deltaY;
  }, { passive: false });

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
