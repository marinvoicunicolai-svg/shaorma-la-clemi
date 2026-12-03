(function () {
  "use strict";

  var cfg = window.SITE_CONFIG || {};
  var STORAGE_KEY = "clemi-lang";
  var currentLang = "ro";

  function cleanPhone(value) {
    return String(value || "").replace(/[^\d+]/g, "");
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

  function mapsQuery() {
    return cfg.mapsQuery || "Shaorma La Clemi, Craiova";
  }

  function mapsSearchUrl() {
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(mapsQuery());
  }

  function setupLinks() {
    var urls = {
      tel: "tel:" + cleanPhone(cfg.phone),
      googleMaps: cfg.googleMapsUrl || mapsSearchUrl(),
      waze: cfg.wazeUrl || "https://waze.com/ul?q=" + encodeURIComponent(mapsQuery()),
      googleReview: cfg.googleReviewUrl || mapsSearchUrl(),
      legalTerms: (cfg.legal && cfg.legal.terms) || "legal.html#termeni",
      legalPrivacy: (cfg.legal && cfg.legal.privacy) || "legal.html#confidentialitate",
      legalAllergens: (cfg.legal && cfg.legal.allergens) || "legal.html#alergeni",
      anpcSal: cfg.anpcSalUrl || "",
      anpcSol: cfg.anpcSolUrl || ""
    };

    document.querySelectorAll("[data-href]").forEach(function (element) {
      var key = element.getAttribute("data-href");
      var url = urls[key];
      if (!url) {
        return;
      }
      element.setAttribute("href", url);
      if (key === "anpcSal" || key === "anpcSol") {
        element.setAttribute("target", "_blank");
        element.setAttribute("rel", "noopener");
      }
    });
  }

  function setupDelivery() {
    var partners = cfg.delivery || {};

    document.querySelectorAll("[data-partner]").forEach(function (card) {
      var key = card.getAttribute("data-partner");
      var url = partners[key];

      if (url) {
        card.classList.remove("is-soon");
        card.classList.add("is-active");
        card.removeAttribute("aria-disabled");
        card.setAttribute("href", url);
        card.setAttribute("target", "_blank");
        card.setAttribute("rel", "noopener");

        var soonBadge = card.querySelector(".partner-soon-badge");
        if (soonBadge) {
          soonBadge.parentNode.removeChild(soonBadge);
        }

        var small = card.querySelector(".partner-text small");
        if (small && small.getAttribute("data-en") === "Coming soon") {
          small.setAttribute("data-en", "Order now");
          small.setAttribute("data-ro", "Comandă acum");
          small.textContent = currentLang === "en" ? "Order now" : "Comandă acum";
        }
      } else {
        card.classList.remove("is-active");
        card.classList.add("is-soon");
        card.setAttribute("href", "#");
        card.setAttribute("aria-disabled", "true");
        card.addEventListener("click", function (event) {
          event.preventDefault();
        });
      }
    });
  }

  function setupMap() {
    var iframe = document.querySelector("[data-map-iframe]");
    if (!iframe || !cfg.mapsQuery) {
      return;
    }
    iframe.setAttribute("src", "https://www.google.com/maps?q=" + encodeURIComponent(cfg.mapsQuery) + "&output=embed");
  }

  function setupReviewsWidget() {
    var container = document.getElementById("google-reviews-widget");
    if (!container || !cfg.googleReviewsWidgetUrl) {
      return;
    }
    var iframe = document.createElement("iframe");
    iframe.setAttribute("src", cfg.googleReviewsWidgetUrl);
    iframe.setAttribute("title", "Google Reviews – Shaorma La Clemi");
    iframe.setAttribute("loading", "lazy");
    iframe.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
    iframe.setAttribute("allowfullscreen", "");
    container.replaceChildren(iframe);
  }

  function setupAnpcIcons() {
    document.querySelectorAll("[data-anpc]").forEach(function (card) {
      var key = card.getAttribute("data-anpc");
      var source = key === "sal" ? cfg.salIcon : cfg.solIcon;
      if (!source) {
        return;
      }
      var image = document.createElement("img");
      image.setAttribute("src", source);
      image.setAttribute("alt", key.toUpperCase());
      image.setAttribute("width", "86");
      image.setAttribute("height", "44");
      image.setAttribute("loading", "lazy");
      var mark = card.querySelector(".anpc-mark");
      if (mark) {
        mark.parentNode.removeChild(mark);
      }
      card.insertBefore(image, card.firstChild);
    });
  }

  function applySiteText(lang) {
    document.querySelectorAll("[data-site]").forEach(function (element) {
      var key = element.getAttribute("data-site");
      var enKey = element.getAttribute("data-site-en");
      var value = lang === "en" && enKey ? cfg[enKey] : cfg[key];
      if (value) {
        element.textContent = value;
      }
    });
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

    applySiteText(currentLang);
    applyMeta(currentLang);
  }

  function setupLanguageSwitch() {
    document.querySelectorAll(".lang-btn").forEach(function (button) {
      button.addEventListener("click", function () {
        applyLanguage(button.getAttribute("data-lang"));
      });
    });
  }

  function setupMenuTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
    var groups = Array.prototype.slice.call(document.querySelectorAll(".menu-group"));

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var category = tab.getAttribute("data-category");

        tabs.forEach(function (item) {
          var isActive = item === tab;
          item.classList.toggle("is-active", isActive);
          item.setAttribute("aria-selected", isActive ? "true" : "false");
        });

        groups.forEach(function (group) {
          var show = category === "all" || group.getAttribute("data-group") === category;
          group.classList.toggle("is-hidden", !show);
        });

        var tabsRow = tab.parentNode;
        if (tabsRow && tabsRow.scrollWidth > tabsRow.clientWidth) {
          tab.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
        }
      });
    });
  }

  function setupHeaderScroll() {
    var header = document.querySelector(".site-header");
    if (!header) {
      return;
    }
    function update() {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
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

    if (!spinBtn || !reels[0] || !reels[1] || !reels[2] || !resultEl || !waBtn) {
      return;
    }

    var STORAGE_KEY = "clemi_slot_daily_v1";
    var SYMBOLS = ["🌯", "🧄", "🍟", "🥤", "🔥"];
    var PRIZES = [
      {
        id: "sauce",
        symbol: "🧄",
        weight: 0.6,
        codeTag: "SOS",
        ro: "Ai câștigat: Sos la alegere GRATIS!",
        en: "You won: FREE sauce of your choice!"
      },
      {
        id: "disc5",
        symbol: "🍟",
        weight: 0.3,
        codeTag: "5%",
        ro: "Ai câștigat: 5% REDUCERE la comandă!",
        en: "You won: 5% OFF your order!"
      },
      {
        id: "jackpot",
        symbol: "🌯",
        weight: 0.1,
        codeTag: "10%",
        ro: "JACKPOT! 10% REDUCERE + Sos Gratis!",
        en: "JACKPOT! 10% OFF + Free Sauce!",
        confetti: true
      }
    ];

    function pad2(n) {
      return n < 10 ? "0" + n : String(n);
    }

    function getTodayKey() {
      var d = new Date();
      return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    }

    function generateCode(tag) {
      var d = new Date();
      var timePart = pad2(d.getHours()) + pad2(d.getMinutes());
      return "CLEMI-" + tag + "-" + timePart;
    }

    function pickWeightedPrize() {
      var r = Math.random();
      var acc = 0;
      for (var i = 0; i < PRIZES.length; i += 1) {
        acc += PRIZES[i].weight;
        if (r < acc) {
          return PRIZES[i];
        }
      }
      return PRIZES[0];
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
      var rawPhone = (window.SITE_CONFIG && window.SITE_CONFIG.phone) || "+40700000000";
      var waPhone = rawPhone.replace(/\D/g, "");
      var msg = currentLang === "en"
        ? "Hi! I played Clemi's Slots and won: " + data.prizeEn + " Code: " + data.code
        : "Salut! Am jucat Păcănelele lui Clemi și am câștigat: " + data.prizeRo + " Cod: " + data.code;
      return "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(msg);
    }

    function showResult(data) {
      reels.forEach(function (reel) {
        reel.textContent = data.symbol;
        reel.classList.remove("is-spinning");
        reel.classList.add("is-locked");
      });
      prizeTitleEl.textContent = currentLang === "en" ? data.prizeEn : data.prizeRo;
      codeEl.textContent = data.code;
      if (dailyNoteEl) {
        dailyNoteEl.textContent = currentLang === "en"
          ? "You already played today. Come back tomorrow for a new spin!"
          : "Ai jucat deja azi. Revino mâine pentru o nouă rotire!";
      }
      waBtn.href = buildWhatsAppUrl(data);
      resultEl.hidden = false;
      spinBtn.disabled = true;
    }

    try {
      var savedRaw = localStorage.getItem(STORAGE_KEY);
      if (savedRaw) {
        var saved = JSON.parse(savedRaw);
        if (saved && saved.dayKey === getTodayKey() && saved.code) {
          showResult(saved);
        }
      }
    } catch (e) {
      // Ignore storage errors
    }

    spinBtn.addEventListener("click", function () {
      if (spinBtn.disabled) {
        return;
      }
      spinBtn.disabled = true;
      resultEl.hidden = true;

      var prize = pickWeightedPrize();
      var stopDelays = [1000, 1500, 2000];
      var intervals = [];

      reels.forEach(function (reel, idx) {
        reel.classList.remove("is-locked");
        reel.classList.add("is-spinning");
        intervals[idx] = window.setInterval(function () {
          reel.textContent = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
        }, 80);

        window.setTimeout(function () {
          window.clearInterval(intervals[idx]);
          reel.textContent = prize.symbol;
          reel.classList.remove("is-spinning");
          reel.classList.add("is-locked");
        }, stopDelays[idx]);
      });

      var spinData = {
        dayKey: getTodayKey(),
        prizeId: prize.id,
        symbol: prize.symbol,
        prizeRo: prize.ro,
        prizeEn: prize.en,
        code: generateCode(prize.codeTag)
      };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(spinData));
      } catch (e) {
        // Ignore storage errors
      }

      window.setTimeout(function () {
        showResult(spinData);
        if (prize.confetti) {
          launchConfetti();
        }
      }, 2050);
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
    setupLinks();
    setupMap();
    setupDelivery();
    setupReviewsWidget();
    setupAnpcIcons();
    setupLanguageSwitch();
    setupMenuTabs();
    setupHeaderScroll();
    setupSlotMachine();
    setupYear();
    applyLanguage(currentLang);
  });
})();
