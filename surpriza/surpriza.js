(function () {
  "use strict";

  var cfg = window.SITE_CONFIG || {};
  var STORAGE_KEY = "clemi-lang";
  var SLOT_STORAGE_KEY = "clemi_slot_daily_v2";
  var OFFER_DAILY_KEY = "clemi_offer_daily_v2";
  var DEVICE_ID_KEY = "clemi_device_id";
  var REF_KEY = "clemi_ref_tag";
  var QR_VALIDATION_BASE = "https://shaorma-la-clemi-ro-7aae1.web.app/admin/#codes?code=";
  var currentLang = "ro";
  var offerInitialized = false;

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function getTodayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function sanitizeRef(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 40);
  }

  function getDeviceId() {
    try {
      var id = localStorage.getItem(DEVICE_ID_KEY);
      if (!id) {
        id =
          window.crypto && window.crypto.randomUUID
            ? window.crypto.randomUUID()
            : "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(DEVICE_ID_KEY, id);
      }
      return id;
    } catch (error) {
      return "";
    }
  }

  function getRef() {
    var fromUrl = "";
    try {
      fromUrl = sanitizeRef(new URLSearchParams(window.location.search).get("ref"));
    } catch (error) {
      fromUrl = "";
    }

    if (fromUrl) {
      try {
        localStorage.setItem(REF_KEY, fromUrl);
      } catch (error) {
        // Ignore storage errors
      }
      return fromUrl;
    }

    try {
      return sanitizeRef(localStorage.getItem(REF_KEY) || "");
    } catch (error) {
      return "";
    }
  }

  var OFFER_ALLOWED_TAGS = {
    B: 1, STRONG: 1, I: 1, EM: 1, U: 1, BR: 1, SPAN: 1, DIV: 1, P: 1
  };

  function normalizeCssColor(v) {
    var s = String(v || "").trim().toLowerCase();
    var m = s.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
    if (m) {
      return (
        "#" +
        [m[1], m[2], m[3]]
          .map(function (n) {
            var h = parseInt(n, 10).toString(16);
            return h.length === 1 ? "0" + h : h;
          })
          .join("")
      );
    }
    return s;
  }

  function offerStyleAllowed(prop, value) {
    var v = normalizeCssColor(value);
    if (prop === "color") return /^#(e6392f|ffc93c|ffffff|111111)$/.test(v);
    if (prop === "font-size") return v === "1.4em" || v === "1.9em";
    if (prop === "text-align") return v === "left" || v === "center";
    if (prop === "font-weight") return v === "bold" || v === "700";
    if (prop === "font-style") return v === "italic";
    if (prop === "text-decoration") return v === "underline";
    return false;
  }

  function filterOfferStyle(el) {
    if (el.hasAttribute("style")) {
      var style = el.style;
      var keep = [];
      var props = ["color", "font-size", "text-align", "font-weight", "font-style", "text-decoration"];
      for (var i = 0; i < props.length; i++) {
        var prop = props[i];
        var val = style.getPropertyValue(prop);
        if (val && offerStyleAllowed(prop, val)) {
          if (prop === "color") {
            keep.push(prop + ": " + normalizeCssColor(val));
          } else {
            keep.push(prop + ": " + val.trim());
          }
        }
      }
      if (keep.length) {
        el.setAttribute("style", keep.join("; "));
      } else {
        el.removeAttribute("style");
      }
    }
    if (el.hasAttribute("align")) {
      var a = String(el.getAttribute("align") || "").toLowerCase();
      if (a === "left" || a === "center") {
        var prev = el.getAttribute("style");
        el.setAttribute("style", (prev ? prev + "; " : "") + "text-align: " + a);
      }
      el.removeAttribute("align");
    }
    var attrs = Array.prototype.slice.call(el.attributes);
    for (var j = 0; j < attrs.length; j++) {
      if (attrs[j].name !== "style") {
        el.removeAttribute(attrs[j].name);
      }
    }
  }

  function sanitizeOfferHtml(html) {
    var box = document.createElement("div");
    box.innerHTML = String(html == null ? "" : html);

    function walk(node) {
      var child = node.firstChild;
      while (child) {
        var next = child.nextSibling;
        if (child.nodeType === 1) {
          walk(child);
          if (child.parentNode && child !== box) {
            var tag = child.tagName;
            if (tag === "SCRIPT" || tag === "STYLE" || !OFFER_ALLOWED_TAGS[tag]) {
              if (tag === "SCRIPT" || tag === "STYLE") {
                child.parentNode.removeChild(child);
              } else {
                var parent = child.parentNode;
                while (child.firstChild) {
                  parent.insertBefore(child.firstChild, child);
                }
                parent.removeChild(child);
              }
            } else {
              filterOfferStyle(child);
            }
          }
        } else if (child.nodeType !== 3) {
          if (child.parentNode) {
            child.parentNode.removeChild(child);
          }
        }
        child = next;
      }
    }

    walk(box);
    return box.innerHTML;
  }

  function setBilingual(element, ro, en, asHtml) {
    if (!element) {
      return;
    }
    if (asHtml) {
      element.setAttribute("data-html", "1");
      element.setAttribute("data-ro", ro);
      element.setAttribute("data-en", en);
      element.innerHTML = sanitizeOfferHtml(currentLang === "en" ? en : ro);
      return;
    }
    element.removeAttribute("data-html");
    element.setAttribute("data-ro", ro);
    element.setAttribute("data-en", en);
    element.textContent = currentLang === "en" ? en : ro;
  }

  function buildQr(boxEl, code) {
    if (!boxEl) {
      return false;
    }
    boxEl.innerHTML = "";

    if (!window.QRCode || !code) {
      return false;
    }

    try {
      new window.QRCode(boxEl, {
        text: QR_VALIDATION_BASE + encodeURIComponent(code),
        width: 168,
        height: 168,
        colorDark: "#111111",
        colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel.M
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function getStoredLang() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      return saved === "en" || saved === "ro" ? saved : "ro";
    } catch (error) {
      return "ro";
    }
  }

  function storeLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (error) {
      return;
    }
  }

  function applyMeta(lang) {
    var body = document.body;
    var bodyTitle = body.getAttribute(lang === "en" ? "data-title-en" : "data-title-ro");
    var bodyDescription = body.getAttribute(lang === "en" ? "data-description-en" : "data-description-ro");
    var title = bodyTitle || (lang === "en" ? cfg.siteTitleEn : cfg.siteTitle);
    var description = bodyDescription || (lang === "en" ? cfg.siteDescriptionEn : cfg.siteDescription);
    if (title) {
      document.title = title;
    }
    var meta = document.querySelector('meta[name="description"]');
    if (meta && description) {
      meta.setAttribute("content", description);
    }
  }

  function applyLanguage(lang) {
    currentLang = lang === "en" ? "en" : "ro";
    document.documentElement.setAttribute("lang", currentLang);
    storeLang(currentLang);

    document.querySelectorAll("[data-en]").forEach(function (element) {
      if (!element.hasAttribute("data-ro")) {
        element.setAttribute("data-ro", element.textContent);
      }
      var ro = element.getAttribute("data-ro");
      var en = element.getAttribute("data-en");
      if (element.getAttribute("data-html") === "1") {
        element.innerHTML = sanitizeOfferHtml(currentLang === "en" ? en : ro);
      } else {
        element.textContent = currentLang === "en" ? en : ro;
      }
    });

    document.querySelectorAll(".lang-btn").forEach(function (button) {
      var isActive = button.getAttribute("data-lang") === currentLang;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", isActive ? "true" : "false");
    });

    applyMeta(currentLang);
  }

  function setupLanguageSwitch() {
    document.querySelectorAll(".lang-btn").forEach(function (button) {
      button.addEventListener("click", function () {
        applyLanguage(button.getAttribute("data-lang"));
      });
    });
  }

  function setupSlotMachine() {
    var spinBtn = document.getElementById("slot-spin-btn");
    var reels = [
      document.getElementById("slot-reel-1"),
      document.getElementById("slot-reel-2"),
      document.getElementById("slot-reel-3")
    ];
    var resultEl = document.getElementById("slot-result");
    var prizeTitleEl = document.getElementById("slot-prize-title");
    var codeEl = document.getElementById("slot-code");
    var dailyNoteEl = document.getElementById("slot-daily-note");
    var waBtn = document.getElementById("slot-wa-btn");
    var confettiEl = document.getElementById("slot-confetti");
    var errorEl = document.getElementById("slot-error");

    if (!spinBtn || !reels[0] || !reels[1] || !reels[2] || !resultEl || !waBtn) {
      return;
    }

    var SYMBOLS = ["🌯", "🧄", "🍟", "🥤", "🔥"];
    var MIN_SPIN_MS = 2050;
    var currentSpinData = null;

    function persistSpin(data) {
      try {
        localStorage.setItem(SLOT_STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        // Ignore storage errors
      }
    }

    function launchConfetti() {
      if (!confettiEl) {
        return;
      }
      confettiEl.innerHTML = "";
      var colors = ["#ffc93c", "#d92d20", "#fff8ea", "#22c55e"];
      for (var i = 0; i < 48; i += 1) {
        var piece = document.createElement("span");
        piece.className = "confetti-piece";
        piece.style.left = (Math.random() * 100).toFixed(1) + "vw";
        piece.style.background = colors[i % colors.length];
        piece.style.animationDuration = (2.2 + Math.random() * 1.6).toFixed(2) + "s";
        piece.style.animationDelay = (Math.random() * 0.4).toFixed(2) + "s";
        confettiEl.appendChild(piece);
      }
      window.setTimeout(function () {
        confettiEl.innerHTML = "";
      }, 4200);
    }

    function buildWhatsAppUrl(data) {
      var rawPhone = (window.SITE_CONFIG && window.SITE_CONFIG.phone) || "+40771556857";
      var waPhone = rawPhone.replace(/\D/g, "");
      var msg = currentLang === "en"
        ? "Hi! I played Clemi's Slots and won: " + data.prizeEn + " Code: " + data.code
        : "Salut! Am jucat Păcănelele lui Clemi și am câștigat: " + data.prizeRo + " Cod: " + data.code;
      return "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(msg);
    }

    function setClaimedState(claimed) {
      var label = waBtn.querySelector("span");
      if (claimed) {
        waBtn.classList.add("is-claimed");
        waBtn.setAttribute("aria-disabled", "true");
        waBtn.setAttribute("data-claimed", "true");
        if (waBtn.hasAttribute("href")) {
          waBtn.setAttribute("data-href", waBtn.getAttribute("href"));
          waBtn.removeAttribute("href");
        }
        if (label) {
          label.setAttribute("data-ro", "Revendicare trimisă pe WhatsApp ✓");
          label.setAttribute("data-en", "Claim sent on WhatsApp ✓");
          label.textContent = currentLang === "en" ? "Claim sent on WhatsApp ✓" : "Revendicare trimisă pe WhatsApp ✓";
        }
      } else {
        waBtn.classList.remove("is-claimed");
        waBtn.removeAttribute("aria-disabled");
        waBtn.removeAttribute("data-claimed");
        if (!waBtn.hasAttribute("href") && waBtn.getAttribute("data-href")) {
          waBtn.setAttribute("href", waBtn.getAttribute("data-href"));
        }
        waBtn.removeAttribute("data-href");
        if (label) {
          label.setAttribute("data-ro", "Revendică pe WhatsApp");
          label.setAttribute("data-en", "Claim on WhatsApp");
          label.textContent = currentLang === "en" ? "Claim on WhatsApp" : "Revendică pe WhatsApp";
        }
      }
    }

    function renderValidationQr(code) {
      var qrEl = document.getElementById("slot-qr");
      var boxEl = document.getElementById("slot-qr-box");
      if (!qrEl || !boxEl) {
        return;
      }
      qrEl.hidden = !buildQr(boxEl, code);
    }

    function showResult(data) {
      currentSpinData = data;
      reels.forEach(function (reel) {
        reel.textContent = data.symbol;
        reel.classList.remove("is-spinning");
        reel.classList.add("is-locked");
      });
      prizeTitleEl.textContent = currentLang === "en" ? data.prizeEn : data.prizeRo;
      codeEl.textContent = data.code;
      renderValidationQr(data.code);
      if (dailyNoteEl) {
        dailyNoteEl.textContent = currentLang === "en"
          ? "You already played today. Come back tomorrow for a new spin!"
          : "Ai jucat deja azi. Revino mâine pentru o nouă rotire!";
      }
      waBtn.href = buildWhatsAppUrl(data);
      setClaimedState(Boolean(data.whatsappClickedAt));
      resultEl.hidden = false;
      spinBtn.disabled = true;
    }

    try {
      var savedRaw = localStorage.getItem(SLOT_STORAGE_KEY);
      if (savedRaw) {
        var saved = JSON.parse(savedRaw);
        if (saved && saved.dayKey === getTodayKey() && saved.code) {
          showResult(saved);
        }
      }
    } catch (e) {
      // Ignore storage errors
    }

    function stopReels(intervals, symbol) {
      reels.forEach(function (reel, idx) {
        window.clearInterval(intervals[idx]);
        reel.textContent = symbol;
        reel.classList.remove("is-spinning");
        reel.classList.add("is-locked");
      });
    }

    waBtn.addEventListener("click", function (event) {
      if (!currentSpinData || !currentSpinData.code || currentSpinData.whatsappClickedAt) {
        event.preventDefault();
        return;
      }

      event.preventDefault();

      var code = currentSpinData.code;
      var waUrl = buildWhatsAppUrl(currentSpinData);
      var claimUrl = "/api/codes/" + encodeURIComponent(code) + "/claim-click";

      currentSpinData.whatsappClickedAt = new Date().toISOString();
      persistSpin(currentSpinData);
      setClaimedState(true);

      var beaconQueued = false;
      if (navigator.sendBeacon) {
        try {
          beaconQueued = navigator.sendBeacon(
            claimUrl,
            new Blob(["{}"], { type: "application/json" })
          );
        } catch (e) {
          beaconQueued = false;
        }
      }

      if (!beaconQueued) {
        fetch(claimUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
          keepalive: true
        })
          .then(function (res) {
            return res.json().then(function (data) {
              if (!res.ok) {
                throw new Error((data && data.error) || "Eroare");
              }
              return data;
            });
          })
          .then(function (data) {
            if (data && data.whatsappClickedAt && currentSpinData && currentSpinData.code === code) {
              currentSpinData.whatsappClickedAt = data.whatsappClickedAt;
              persistSpin(currentSpinData);
            }
          })
          .catch(function () {
            // Pastram starea locala optimista daca serverul nu raspunde.
          });
      }

      window.open(waUrl, "_blank", "noopener,noreferrer");
    });

    spinBtn.addEventListener("click", function () {
      if (spinBtn.disabled) {
        return;
      }
      spinBtn.disabled = true;
      resultEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = true;
        errorEl.textContent = "";
      }

      var intervals = [];
      reels.forEach(function (reel, idx) {
        reel.classList.remove("is-locked");
        reel.classList.add("is-spinning");
        intervals[idx] = window.setInterval(function () {
          reel.textContent = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
        }, 80);
      });

      var startedAt = Date.now();

      fetch("/api/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ref: getRef(), deviceId: getDeviceId() })
      })
        .then(function (res) {
          return res.text().then(function (text) {
            var data = null;
            try {
              data = text ? JSON.parse(text) : null;
            } catch (e) {
              data = null;
            }
            if (!res.ok || !data) {
              throw new Error((data && data.error) || "Serverul de jocuri nu este disponibil.");
            }
            return data;
          });
        })
        .then(function (data) {
          var remaining = Math.max(0, MIN_SPIN_MS - (Date.now() - startedAt));
          window.setTimeout(function () {
            stopReels(intervals, data.symbol || "🌯");

            var spinData = {
              dayKey: getTodayKey(),
              prizeId: data.prizeId,
              symbol: data.symbol,
              prizeRo: data.prizeRo,
              prizeEn: data.prizeEn,
              code: data.code,
              createdAt: data.createdAt,
              device: data.device,
              whatsappClickedAt: null
            };

            persistSpin(spinData);
            showResult(spinData);
            if (data.prizeId === "jackpot") {
              launchConfetti();
            }
          }, remaining);
        })
        .catch(function (err) {
          stopReels(intervals, "🌯");
          spinBtn.disabled = false;
          if (errorEl) {
            errorEl.textContent = err.message || "A apărut o eroare. Încearcă din nou.";
            errorEl.hidden = false;
          }
        });
    });
  }

  function showSlotMode() {
    var slotMachine = document.getElementById("slot-machine");
    var offerCard = document.getElementById("offer-card");
    if (slotMachine) {
      slotMachine.hidden = false;
    }
    if (offerCard) {
      offerCard.hidden = true;
    }

    setBilingual(document.getElementById("surprise-eyebrow"), "Mini-joc", "Mini-game");
    setBilingual(
      document.getElementById("surprise-title"),
      "Păcănelele lui Clemi — Câștigă la Shaorma!",
      "Clemi's Slots — Win at Shaorma!"
    );
    setBilingual(
      document.getElementById("surprise-sub"),
      "Învârte o dată pe zi. Fiecare rotire îți aduce un premiu pe care îl revendici direct pe WhatsApp.",
      "Spin once a day. Every spin wins a prize you can claim right away on WhatsApp."
    );
  }

  function showOfferMode(offerCfg) {
    var slotMachine = document.getElementById("slot-machine");
    var offerCard = document.getElementById("offer-card");
    if (slotMachine) {
      slotMachine.hidden = true;
    }
    if (offerCard) {
      offerCard.hidden = false;
    }

    var isFree = offerCfg.mode === "gratuit";
    var emoji = document.querySelector("#offer-card .offer-emoji");
    if (emoji) {
      emoji.textContent = isFree ? "🎁" : "🏷";
    }

    setBilingual(document.getElementById("surprise-eyebrow"), "Oferta zilei", "Today's offer");
    setBilingual(
      document.getElementById("surprise-title"),
      "Oferta Zilei — Shaorma La Clemi",
      "Today's Offer — Shaorma La Clemi"
    );

    if (isFree) {
      setBilingual(
        document.getElementById("surprise-sub"),
        "Revendică-ți codul unic și arată QR-ul la casă. Un cod pe zi, per dispozitiv.",
        "Claim your unique code and show the QR at the counter. One code per day, per device."
      );
    } else {
      setBilingual(
        document.getElementById("surprise-sub"),
        "Profită de reducerea zilei. Arată oferta la casă.",
        "Enjoy today's discount. Show the offer at the counter."
      );
    }

    setBilingual(
      document.getElementById("offer-title"),
      offerCfg.offerRo || (isFree ? "Ofertă gratuită!" : "Reducere specială!"),
      offerCfg.offerEn || (isFree ? "Free offer!" : "Special discount!"),
      true
    );

    var detailsEl = document.getElementById("offer-details");
    if (detailsEl) {
      var detailsRo = offerCfg.detailsRo || "";
      var detailsEn = offerCfg.detailsEn || "";
      setBilingual(detailsEl, detailsRo || detailsEn, detailsEn || detailsRo, true);
      detailsEl.hidden = !detailsRo && !detailsEn;
    }

    var offerSub = document.getElementById("offer-sub");
    var secretWrap = document.getElementById("offer-secret-wrap");
    var claimBtn = document.getElementById("offer-claim-btn");
    var menuBtn = document.getElementById("offer-menu-btn");
    var resultEl = document.getElementById("offer-result");
    var errorEl = document.getElementById("offer-error");

    if (resultEl) {
      resultEl.hidden = true;
    }
    if (errorEl) {
      errorEl.hidden = true;
    }

    if (isFree) {
      if (offerSub) {
        offerSub.hidden = false;
      }
      if (menuBtn) {
        menuBtn.hidden = true;
      }
      if (claimBtn) {
        claimBtn.hidden = false;
      }
      if (secretWrap) {
        secretWrap.hidden = !offerCfg.secretRequired;
      }
      setupOfferClaim();
      return;
    }

    if (offerSub) {
      offerSub.hidden = true;
    }
    if (claimBtn) {
      claimBtn.hidden = true;
    }
    if (secretWrap) {
      secretWrap.hidden = true;
    }
    if (menuBtn) {
      menuBtn.hidden = false;
    }
  }

  function renderOfferResult(record) {
    var claimBtn = document.getElementById("offer-claim-btn");
    var resultEl = document.getElementById("offer-result");
    var codeEl = document.getElementById("offer-code");
    var qrEl = document.getElementById("offer-qr");
    var boxEl = document.getElementById("offer-qr-box");
    var noteEl = document.getElementById("offer-daily-note");
    var secretWrap = document.getElementById("offer-secret-wrap");

    if (!resultEl || !codeEl) {
      return;
    }

    codeEl.textContent = record.code;
    if (qrEl && boxEl) {
      qrEl.hidden = !buildQr(boxEl, record.code);
    }
    if (noteEl) {
      noteEl.textContent =
        currentLang === "en"
          ? "You already claimed today. Come back tomorrow for a new code!"
          : "Ai revendicat deja azi. Revino mâine pentru un nou cod!";
    }
    if (claimBtn) {
      claimBtn.hidden = true;
    }
    if (secretWrap) {
      secretWrap.hidden = true;
    }
    resultEl.hidden = false;
  }

  function restoreOfferState() {
    try {
      var raw = localStorage.getItem(OFFER_DAILY_KEY);
      if (!raw) {
        return;
      }
      var saved = JSON.parse(raw);
      if (saved && saved.dayKey === getTodayKey() && saved.code) {
        renderOfferResult(saved);
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  function claimOffer() {
    var claimBtn = document.getElementById("offer-claim-btn");
    var errorEl = document.getElementById("offer-error");
    var secretError = document.getElementById("offer-secret-error");
    var secretInput = document.getElementById("offer-secret-input");

    if (!claimBtn || claimBtn.disabled) {
      return;
    }

    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = "";
    }
    if (secretError) {
      secretError.hidden = true;
      secretError.textContent = "";
    }
    claimBtn.disabled = true;

    var payload = {
      deviceId: getDeviceId(),
      ref: getRef(),
      secretWord: secretInput ? secretInput.value.trim() : ""
    };

    fetch("/api/surprise/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res.text().then(function (text) {
          var data = null;
          try {
            data = text ? JSON.parse(text) : null;
          } catch (e) {
            data = null;
          }
          if (!res.ok || !data) {
            var err = new Error((data && data.error) || "Serverul nu este disponibil.");
            err.reason = data && data.reason;
            throw err;
          }
          return data;
        });
      })
      .then(function (data) {
        var record = {
          dayKey: getTodayKey(),
          code: data.code,
          prizeId: data.prizeId,
          symbol: data.symbol,
          prizeRo: data.prizeRo,
          prizeEn: data.prizeEn,
          createdAt: data.createdAt,
          ref: data.ref || getRef()
        };
        try {
          localStorage.setItem(OFFER_DAILY_KEY, JSON.stringify(record));
        } catch (e) {
          // Ignore storage errors
        }
        renderOfferResult(record);
      })
      .catch(function (err) {
        claimBtn.disabled = false;
        if (err && (err.reason === "secret-required" || err.reason === "secret-invalid")) {
          if (secretError) {
            secretError.textContent = err.message;
            secretError.hidden = false;
          }
          if (secretInput) {
            secretInput.focus();
          }
        } else if (errorEl) {
          errorEl.textContent = err.message || "A apărut o eroare. Încearcă din nou.";
          errorEl.hidden = false;
        }
      });
  }

  function setupOfferClaim() {
    if (offerInitialized) {
      restoreOfferState();
      return;
    }
    offerInitialized = true;

    var claimBtn = document.getElementById("offer-claim-btn");
    var secretInput = document.getElementById("offer-secret-input");

    if (claimBtn) {
      claimBtn.addEventListener("click", claimOffer);
    }
    if (secretInput) {
      secretInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          claimOffer();
        }
      });
    }

    restoreOfferState();
  }

  function loadSurpriseMode() {
    fetch("/api/surprise/config")
      .then(function (res) {
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        return res.json();
      })
      .then(function (data) {
        if (data && data.mode && data.mode !== "joc") {
          showOfferMode(data);
        } else {
          showSlotMode();
        }
      })
      .catch(function () {
        showSlotMode();
      });
  }

  function setupYear() {
    var year = String(new Date().getFullYear());
    document.querySelectorAll("[data-year]").forEach(function (element) {
      element.textContent = year;
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    currentLang = getStoredLang();
    setupLanguageSwitch();
    setupSlotMachine();
    setupYear();
    applyLanguage(currentLang);
    loadSurpriseMode();
  });
})();
