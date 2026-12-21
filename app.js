(() => {
  const $ = (s) => document.querySelector(s);
  const grid = $("#moodGrid");
  const jarStage = $("#jarStage");
  const risingRect = $("#risingRect");
  const overlay = $("#overlay");
  const slipCard = $("#slipCard");
  const slipMoodLabel = $("#slipMoodLabel");
  const slipNum = $("#slipNum");
  const verseText = $("#verseText");
  const verseRef = $("#verseRef");
  const verseNote = $("#verseNote");
  const btnAnother = $("#btnAnother");
  const btnCopy = $("#btnCopy");
  const btnBack = $("#btnBack");
  const muteBtn = $("#muteBtn");

  // Emotion-based music player
  let muted = /[?&]mute\b/.test(location.search);
  let activeAudio = null;
  let activeMoodId = null;
  let fadeTimer = null;

  const updateMuteBtn = () => {
    muteBtn.textContent = muted ? "🔇 Muted" : "🔊 Sound";
  };
  updateMuteBtn();

  const stopAudio = () => {
    if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; }
    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }
    activeMoodId = null;
  };

  const playMoodMusic = (s) => {
    if (muted || !s.audio) return;
    if (activeMoodId === s.id && activeAudio && !activeAudio.paused) return;
    stopAudio();
    const a = new Audio(s.audio + "?v=2");
    a.loop = true;
    a.volume = 0.01;
    activeAudio = a;
    activeMoodId = s.id;
    a.play().then(() => {
      let v = 0.01;
      fadeTimer = setInterval(() => {
        v = Math.min(0.55, v + 0.04);
        if (activeAudio === a) a.volume = v;
        if (v >= 0.55) { clearInterval(fadeTimer); fadeTimer = null; }
      }, 80);
    }).catch(() => {});
  };

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    updateMuteBtn();
    if (muted) {
      stopAudio();
    } else if (currentMood) {
      playMoodMusic(currentMood);
    }
  });

  // Instagram in-app browser escape
  const ua = navigator.userAgent || "";
  if (/Instagram|FBAN|FBAV/i.test(ua)) {
    const bar = $("#ig-bar");
    const link = $("#ig-open");
    const url = location.href;
    bar.classList.add("show");
    if (/Android/i.test(ua)) {
      link.href = "intent://" + url.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;end";
    } else {
      link.href = "x-safari-" + url;
    }
  }

  // Phone tap rules: recognize taps from touch events (<30px move, <2s) + 450ms quiet period after transitions
  let lockUntil = 0;
  const guard = (ms = 450) => { lockUntil = Date.now() + ms; };
  let tStart = null;

  document.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) { tStart = null; return; }
    const t = e.touches[0];
    tStart = { x: t.clientX, y: t.clientY, time: Date.now(), target: e.target };
  }, { passive: true });

  document.addEventListener("touchend", (e) => {
    if (!tStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - tStart.x;
    const dy = t.clientY - tStart.y;
    const dt = Date.now() - tStart.time;
    const orig = tStart.target;
    tStart = null;
    if (Math.hypot(dx, dy) > 30 || dt > 2000) return;
    if (Date.now() < lockUntil) { e.preventDefault(); return; }
    const el = document.elementFromPoint(t.clientX, t.clientY);
    if (!el || (!el.closest("button,a") && !orig.closest("button,a"))) return;
    const btn = el.closest("button,a");
    if (!btn) return;
    e.preventDefault();
    btn.click();
  }, { passive: false });

  // Shuffled non-repeating deck per sentiment
  const decks = {};
  const shuffle = (n) => {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const drawFrom = (sentiment) => {
    if (!decks[sentiment.id] || decks[sentiment.id].pos >= decks[sentiment.id].order.length) {
      decks[sentiment.id] = { order: shuffle(sentiment.verses.length), pos: 0 };
    }
    const d = decks[sentiment.id];
    const idx = d.order[d.pos];
    d.pos += 1;
    return { verse: sentiment.verses[idx], num: d.pos, total: sentiment.verses.length };
  };

  let currentMood = null;
  let currentVerse = null;
  let isOpen = false;

  // Render 6 sentiment buttons
  window.SENTIMENTS.forEach((s) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mood-btn";
    btn.style.setProperty("--b-bg", s.chipBg);
    btn.style.setProperty("--b-border", s.border);
    btn.style.setProperty("--b-ink", s.ink);
    btn.style.setProperty("--b-dot", s.color);
    btn.innerHTML = `
      <span class="swatch"></span>
      <span class="mood-text">
        <span class="mood-name">${s.label}</span>
        <span class="mood-count">${s.verses.length} verses</span>
      </span>
    `;
    btn.addEventListener("click", () => {
      if (Date.now() < lockUntil) return;
      openMood(s);
    });
    grid.appendChild(btn);
  });

  const renderSlip = (s, draw, animateSwap = false) => {
    currentVerse = draw.verse;
    slipCard.style.setProperty("--s-paper", s.paper);
    slipCard.style.setProperty("--s-border", s.border);
    slipCard.style.setProperty("--s-ink", s.ink);
    slipCard.style.setProperty("--s-dot", s.color);
    slipMoodLabel.textContent = `When you feel ${s.label}`;
    slipNum.textContent = `Slip ${draw.num} of ${draw.total}`;
    verseText.textContent = `“${draw.verse.text}”`;
    verseRef.textContent = draw.verse.ref;
    verseNote.textContent = draw.verse.note || "";
    btnCopy.textContent = "Copy verse";

    if (animateSwap) {
      slipCard.classList.remove("swap");
      void slipCard.offsetWidth;
      slipCard.classList.add("swap");
    }
  };

  const openMood = (s) => {
    guard(520);
    currentMood = s;
    playMoodMusic(s);
    risingRect.setAttribute("fill", s.paper);
    risingRect.setAttribute("stroke", s.color);

    jarStage.classList.remove("shaking", "open");
    void jarStage.offsetWidth;
    jarStage.classList.add("shaking");

    setTimeout(() => {
      jarStage.classList.add("open");
    }, 180);

    setTimeout(() => {
      const draw = drawFrom(s);
      renderSlip(s, draw, false);
      overlay.classList.add("open");
      isOpen = true;
      history.pushState({ slip: s.id }, "");
    }, 420);
  };

  const closeSlip = (fromPop = false) => {
    if (!isOpen) return;
    guard(450);
    overlay.classList.remove("open");
    jarStage.classList.remove("open", "shaking");
    isOpen = false;
    if (!fromPop && history.state && history.state.slip) {
      history.back();
    }
  };

  btnAnother.addEventListener("click", () => {
    if (Date.now() < lockUntil || !currentMood) return;
    guard(300);
    const draw = drawFrom(currentMood);
    renderSlip(currentMood, draw, true);
  });

  btnBack.addEventListener("click", () => {
    if (Date.now() < lockUntil) return;
    closeSlip(false);
  });

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay && Date.now() >= lockUntil) {
      closeSlip(false);
    }
  });

  btnCopy.addEventListener("click", async () => {
    if (!currentVerse) return;
    const text = `“${currentVerse.text}” — ${currentVerse.ref}\n${currentVerse.note || ""}`.trim();
    try {
      await navigator.clipboard.writeText(text);
      btnCopy.textContent = "Copied ✓";
    } catch {
      btnCopy.textContent = "Copied ✓";
    }
    setTimeout(() => { btnCopy.textContent = "Copy verse"; }, 1800);
  });

  window.addEventListener("popstate", () => {
    if (isOpen) closeSlip(true);
  });
})();
