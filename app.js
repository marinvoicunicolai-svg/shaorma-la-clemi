(function () {
  "use strict";

  var cfg = window.SITE_CONFIG || {};
  var STORAGE_KEY = "clemi-lang";
  var SLOT_STORAGE_KEY = "clemi_slot_daily_v2";
  var currentLang = "ro";

  // Meniu implicit folosit daca products.json nu poate fi incarcat (ex. deschidere directa din fisier).
  var FALLBACK_MENU = {"categories":[{"id":"lipie","name":"Shaorma la lipie","nameEn":"Shaorma wraps"},{"id":"farfurie","name":"Shaorma la farfurie","nameEn":"Shaorma plates"},{"id":"meniuri","name":"Meniuri","nameEn":"Combos"},{"id":"bauturi","name":"Băuturi","nameEn":"Drinks"},{"id":"extra","name":"Extra & Garnituri","nameEn":"Sides & Extras"}],"products":[{"id":"prod-1","category":"lipie","name":"Shaorma Pui","nameEn":"Chicken Shaorma","price":30,"weight":"120g carne","weightEn":"120g meat","description":"Carne de pui (120g), lipie, cartofi, legume și sosuri","descriptionEn":"Chicken meat (120g), pita, fries, vegetables and sauces","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-2","category":"lipie","name":"Shaorma Vită-Curcan","nameEn":"Beef & Turkey Shaorma","price":35,"weight":"120g carne","weightEn":"120g meat","description":"Carne vită-curcan (120g), lipie, cartofi, legume și sosuri","descriptionEn":"Beef and turkey meat (120g), pita, fries, vegetables and sauces","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-3","category":"lipie","name":"Shaorma Pui Mare","nameEn":"Large Chicken Shaorma","price":"34 – 43","weight":"180g carne","weightEn":"180g meat","description":"Carne de pui (180g), lipie, cartofi, legume și sosuri","descriptionEn":"Chicken meat (180g), pita, fries, vegetables and sauces","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-4","category":"lipie","name":"Shaorma Vită-Curcan Mare","nameEn":"Large Beef & Turkey Shaorma","price":"39 – 48","weight":"180g carne","weightEn":"180g meat","description":"Carne vită-curcan (180g), lipie, cartofi, legume și sosuri","descriptionEn":"Beef and turkey meat (180g), pita, fries, vegetables and sauces","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-5","category":"lipie","name":"Cheese Kebab Pui","nameEn":"Chicken Cheese Kebab","price":35,"weight":"120g carne","weightEn":"120g meat","description":"Carne de pui (120g), lipie, cartofi, legume, sosuri, cheddar și mozzarella","descriptionEn":"Chicken meat (120g), pita, fries, vegetables, sauces, cheddar and mozzarella","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-6","category":"lipie","name":"Cheese Kebab Vită-Curcan","nameEn":"Beef & Turkey Cheese Kebab","price":40,"weight":"120g carne","weightEn":"120g meat","description":"Carne vită-curcan (120g), lipie, cartofi, legume, sosuri, cheddar și mozzarella","descriptionEn":"Beef and turkey meat (120g), pita, fries, vegetables, sauces, cheddar and mozzarella","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-7","category":"farfurie","name":"Shaorma la Farfurie Pui","nameEn":"Chicken Shaorma Plate","price":"38 – 46","weight":"200g carne","weightEn":"200g meat","description":"Carne de pui (200g), lipie, cartofi, legume și sosuri","descriptionEn":"Chicken meat (200g), pita, fries, vegetables and sauces","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-8","category":"farfurie","name":"Shaorma la Farfurie Vită-Curcan","nameEn":"Beef & Turkey Shaorma Plate","price":43,"weight":"200g carne","weightEn":"200g meat","description":"Carne vită-curcan (200g), lipie, cartofi, legume și sosuri","descriptionEn":"Beef and turkey meat (200g), pita, fries, vegetables and sauces","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-9","category":"meniuri","name":"Meniu Crispy","nameEn":"Crispy Menu","price":40,"weight":"350g (200g crispy + 150g cartofi)","weightEn":"350g (200g crispy + 150g fries)","description":"Crispy de pui (200g), cartofi (150g), 2 sosuri la alegere","descriptionEn":"Crispy chicken (200g), fries (150g), 2 sauces of your choice","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-10","category":"bauturi","name":"Fanta","nameEn":"Fanta","price":10,"weight":"330ml","weightEn":"330ml","description":"","descriptionEn":"","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-11","category":"bauturi","name":"Coca-Cola Zero","nameEn":"Coca-Cola Zero","price":10,"weight":"330ml","weightEn":"330ml","description":"","descriptionEn":"","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-12","category":"bauturi","name":"Apă Plată Dorna","nameEn":"Dorna Still Water","price":8,"weight":"500ml","weightEn":"500ml","description":"","descriptionEn":"","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-13","category":"bauturi","name":"Apă Minerală Dorna","nameEn":"Dorna Sparkling Water","price":8,"weight":"500ml","weightEn":"500ml","description":"","descriptionEn":"","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-14","category":"extra","name":"Cartofi prăjiți","nameEn":"French Fries","price":10,"weight":"150g + 2 sosuri la alegere","weightEn":"150g + 2 sauces of choice","description":"","descriptionEn":"","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-15","category":"extra","name":"Extra carne pui","nameEn":"Extra Chicken Meat","price":4,"weight":"50g","weightEn":"50g","description":"","descriptionEn":"","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true},{"id":"prod-16","category":"extra","name":"Extra carne vită-curcan","nameEn":"Extra Beef-Turkey Meat","price":6,"weight":"50g","weightEn":"50g","description":"","descriptionEn":"","allergens":"","allergensEn":"","badge":"","badgeEn":"","badgeStyle":"","image":"","available":true}]};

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

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var category = tab.getAttribute("data-category");
        var groups = Array.prototype.slice.call(document.querySelectorAll(".menu-group"));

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

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMenu(data) {
    var container = document.getElementById("menu-groups");
    if (!container || !data || !Array.isArray(data.categories) || !Array.isArray(data.products)) {
      return;
    }

    var html = "";
    data.categories.forEach(function (cat) {
      var items = data.products.filter(function (p) {
        return p.category === cat.id;
      });
      if (!items.length) {
        return;
      }

      html += '<div class="menu-group" data-group="' + escapeHtml(cat.id) + '">';
      html += '<h3 class="group-title"><span data-en="' + escapeHtml(cat.nameEn || cat.name) + '">' + escapeHtml(cat.name) + "</span></h3>";
      html += '<div class="products">';

      items.forEach(function (item) {
        var isOut = item.available === false;
        html += '<article class="product' + (isOut ? " is-unavailable" : "") + '" data-category="' + escapeHtml(item.category) + '">';
        if (item.image) {
          html += '<div class="product-thumb"><img src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(item.name) + '" loading="lazy"></div>';
        }
        html += '<div class="product-top">';
        html += '<h4><span data-en="' + escapeHtml(item.nameEn || item.name) + '">' + escapeHtml(item.name) + "</span></h4>";
        html += '<span class="price" data-en="' + escapeHtml(item.price) + ' RON">' + escapeHtml(item.price) + " lei</span>";
        html += "</div>";

        html += '<p class="product-meta">';
        if (item.weight) {
          html += '<span class="weight" data-en="' + escapeHtml(item.weightEn || item.weight) + '">' + escapeHtml(item.weight) + "</span>";
        }
        if (isOut) {
          html += '<span class="badge badge-out"><span data-en="Out of stock">Indisponibil</span></span>';
        } else if (item.badge) {
          var badgeClass = "badge" + (item.badgeStyle ? " " + escapeHtml(item.badgeStyle) : "");
          html += '<span class="' + badgeClass + '"><span data-en="' + escapeHtml(item.badgeEn || item.badge) + '">' + escapeHtml(item.badge) + "</span></span>";
        }
        html += "</p>";

        if (item.description) {
          html += '<p class="product-ingredients"><strong><span data-en="Ingredients:">Ingrediente:</span></strong> <span data-en="' + escapeHtml(item.descriptionEn || item.description) + '">' + escapeHtml(item.description) + "</span></p>";
        }
        if (item.allergens) {
          html += '<p class="product-allergens"><strong><span data-en="Allergens:">Alergeni:</span></strong> <span data-en="' + escapeHtml(item.allergensEn || item.allergens) + '">' + escapeHtml(item.allergens) + "</span></p>";
        }
        html += "</article>";
      });

      html += "</div></div>";
    });

    container.innerHTML = html;
    applyLanguage(currentLang);
  }

  function loadMenu() {
    var container = document.getElementById("menu-groups");
    if (!container) {
      return;
    }

    var renderedKey = "";

    function fetchMenu(url) {
      return fetch(url)
        .then(function (res) {
          if (!res.ok) {
            throw new Error("HTTP " + res.status);
          }
          return res.json();
        })
        .then(function (data) {
          if (!data || !Array.isArray(data.categories) || !Array.isArray(data.products) || !data.products.length) {
            throw new Error("Meniu invalid");
          }
          return data;
        });
    }

    function renderOnce(data) {
      var key = JSON.stringify(data);
      if (key === renderedKey) {
        return;
      }
      renderedKey = key;
      renderMenu(data);
    }

    fetchMenu("products.json?v=" + Date.now())
      .then(renderOnce)
      .catch(function () {
        return fetchMenu("/api/products?v=" + Date.now()).then(renderOnce);
      })
      .catch(function (err) {
        console.warn("Nu am putut încărca meniul, folosesc meniul implicit:", err);
        renderMenu(FALLBACK_MENU);
      });

    fetchMenu("/api/products?v=" + Date.now())
      .then(renderOnce)
      .catch(function () {
        // Meniul static a fost deja afisat.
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
    loadMenu();
    setupHeaderScroll();
    setupSlotMachine();
    setupYear();
    applyLanguage(currentLang);
  });
})();
