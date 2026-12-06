(function () {
  "use strict";

  var cfg = window.SITE_CONFIG || {};
  var STORAGE_KEY = "clemi-lang";
  var SLOT_STORAGE_KEY = "clemi_slot_daily_v2";
  var currentLang = "ro";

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
      element.textContent = currentLang === "en" ? en : ro;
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

    function pad2(n) {
      return n < 10 ? "0" + n : String(n);
    }

    function getTodayKey() {
      var d = new Date();
      return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    }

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

    var QR_VALIDATION_BASE = "https://shaorma-la-clemi-ro-7aae1.web.app/admin/#codes?code=";

    function renderValidationQr(code) {
      var qrEl = document.getElementById("slot-qr");
      var boxEl = document.getElementById("slot-qr-box");
      if (!qrEl || !boxEl) {
        return;
      }

      boxEl.innerHTML = "";

      if (!window.QRCode || !code) {
        qrEl.hidden = true;
        return;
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
        qrEl.hidden = false;
      } catch (e) {
        qrEl.hidden = true;
      }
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

      fetch("/api/spin", { method: "POST", headers: { "Content-Type": "application/json" } })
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
  });
})();
