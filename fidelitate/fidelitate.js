(function () {
  "use strict";

  var cfg = window.SITE_CONFIG || {};
  var DEVICE_ID_KEY = "clemi_loyalty_device_id";
  var CARD_ID_KEY = "clemi_loyalty_card_id";
  var PHONE_LINKED_KEY = "clemi_loyalty_phone_linked";
  var STORAGE_KEY = "clemi-lang";
  var currentLang = "ro";

  var btnLinkPhone = document.getElementById("btn-link-phone");
  var btnRedeem = document.getElementById("btn-redeem");
  var stampsRow = document.getElementById("stamps-row");
  var stampsCurrent = document.getElementById("stamps-current");
  var stampsNeeded = document.getElementById("stamps-needed");
  var cardNameDisplay = document.getElementById("card-name-display");
  var cardIdValue = document.getElementById("card-id-value");
  var cardQr = document.getElementById("card-qr");
  var cardQrHint = document.getElementById("card-qr-hint");
  var infoStamps = document.getElementById("info-stamps");
  var infoRewards = document.getElementById("info-rewards");
  var infoRedeemed = document.getElementById("info-redeemed");
  var messageEl = document.getElementById("message");

  var deviceId = "";
  var cardId = "";
  var stampsNeededVal = 5;

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function getStoredLang() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      return saved === "en" || saved === "ro" ? saved : "ro";
    } catch (e) { return "ro"; }
  }
  function storeLang(lang) {
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
  }
  function applyLanguage(lang) {
    currentLang = lang === "en" ? "en" : "ro";
    document.documentElement.setAttribute("lang", currentLang);
    storeLang(currentLang);
    document.querySelectorAll("[data-en]").forEach(function (el) {
      if (!el.hasAttribute("data-ro")) {
        el.setAttribute("data-ro", el.textContent);
      }
      var ro = el.getAttribute("data-ro");
      var en = el.getAttribute("data-en");
      el.textContent = currentLang === "en" ? en : ro;
    });
    document.querySelectorAll(".lang-btn").forEach(function (btn) {
      var active = btn.getAttribute("data-lang") === currentLang;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function showMessage(text, type) {
    if (!messageEl) return;
    messageEl.textContent = text;
    messageEl.className = "message " + (type === "err" ? "err" : "ok");
    messageEl.hidden = false;
    setTimeout(function () { messageEl.hidden = true; }, 4000);
  }

  function getDeviceId() {
    try {
      var id = localStorage.getItem(DEVICE_ID_KEY);
      if (!id) {
        id = (window.crypto && window.crypto.randomUUID)
          ? window.crypto.randomUUID()
          : "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(DEVICE_ID_KEY, id);
      }
      return id;
    } catch (e) { return ""; }
  }

  function buildQr(boxEl, text) {
    if (!boxEl || typeof window.qrcode !== "function" || !text) return false;
    boxEl.innerHTML = "";
    try {
      var qr = window.qrcode(0, "M");
      qr.addData(text);
      qr.make();
      boxEl.innerHTML = qr.createSvgTag({
        cellSize: 4,
        margin: 16,
        scalable: true,
        alt: text
      });
      return true;
    } catch (e) {
      boxEl.innerHTML = "";
      return false;
    }
  }

  function renderStamps(stamps, needed) {
    if (!stampsRow) return;
    stampsRow.innerHTML = "";
    var count = Math.max(0, Math.min(Number(stamps || 0), needed));
    for (var i = 0; i < needed; i += 1) {
      var s = document.createElement("div");
      s.className = "stamp " + (i < count ? "filled" : "empty");
      s.setAttribute("aria-label", (i + 1) + " stamp" + (i + 1 > 1 ? "uri" : ""));
      stampsRow.appendChild(s);
    }
    if (stampsCurrent) stampsCurrent.textContent = count;
    if (stampsNeeded) stampsNeeded.textContent = needed;
  }

  function updateUI(card) {
    if (!card) return;
    cardId = card.cardId || "";
    deviceId = card.deviceId || "";

    if (cardIdValue) cardIdValue.textContent = cardId || "—";
    if (cardNameDisplay) {
      var name = card.customerName || "Client";
      cardNameDisplay.textContent = name;
    }
    if (infoStamps) infoStamps.textContent = card.stamps || 0;
    if (infoRewards) infoRewards.textContent = card.rewardsEarned || 0;
    if (infoRedeemed) infoRedeemed.textContent = card.rewardsRedeemed || 0;

    renderStamps(card.stamps, stampsNeededVal);

    var canRedeem = Number(card.stamps || 0) >= stampsNeededVal;
    if (btnRedeem) {
      btnRedeem.disabled = !canRedeem;
      if (canRedeem) {
        btnRedeem.textContent = currentLang === "en" ? "Claim free shaorma" : "Implasteaza shaorma gratuita";
      } else {
        btnRedeem.textContent = currentLang === "en"
          ? "Need " + (stampsNeededVal - Number(card.stamps || 0)) + " more stamp(s)"
          : "Mai sunt necesare " + (stampsNeededVal - Number(card.stamps || 0)) + " stamp-uri";
      }
    }

    //     // Telefonul neadaugat - butonul de linkare ramane vizibil
    if (btnLinkPhone) {
      if (!card.phone) {
        btnLinkPhone.hidden = false;
      } else {
        btnLinkPhone.hidden = true;
        btnLinkPhone.textContent = currentLang === "en" ? "Phone linked" : "Telefonul este adaugat";
        btnLinkPhone.disabled = true;
      }
    }

    // QR cu card_id pentru scanare admin
    if (cardQr && cardId) {
      var qrText = cardId;
      cardQrHint.hidden = false;
      buildQr(cardQr, qrText);
    }
  }

  function api(url, options) {
    return fetch(url, options).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          throw new Error(data.error || "Eroare server");
        }
        return data;
      });
    });
  }

  function loadCard() {
    deviceId = getDeviceId();
    if (!deviceId) {
      showMessage(currentLang === "en" ? "Unable to initialize device." : "Nu am putut initializa dispozitivul.", "err");
      return;
    }
    api("/api/loyalty/card?deviceId=" + encodeURIComponent(deviceId))
      .then(function (data) {
        updateUI(data);
      })
      .catch(function (err) {
        showMessage(err.message, "err");
      });
  }

  function linkPhone() {
    var phone = prompt(currentLang === "en" ? "Enter your phone number:" : "Introdu numarul de telefon:");
    if (!phone) return;
    var trimmed = phone.replace(/[^\d+]/g, "").trim();
    if (!trimmed) {
      showMessage(currentLang === "en" ? "Invalid phone number." : "Numar de telefon invalid.", "err");
      return;
    }
    api("/api/loyalty/card/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: deviceId, phone: trimmed })
    })
      .then(function (data) {
        try { localStorage.setItem(PHONE_LINKED_KEY, "1"); } catch (e) {}
        showMessage(currentLang === "en" ? "Phone linked to card!" : "Numarul de telefon a fost adaugat!", "ok");
        loadCard();
      })
      .catch(function (err) {
        showMessage(err.message, "err");
      });
  }

  function redeem() {
    if (!cardId || !deviceId) {
      showMessage(currentLang === "en" ? "Card not initialized." : "Cardul nu este initializat.", "err");
      return;
    }
    if (!confirm(currentLang === "en" ? "Claim your free shaorma now? This will reset your stamps." : "Imbracati shaorma gratuita acum? Stamp-urile se vor reseta.")) {
      return;
    }
    api("/api/loyalty/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: cardId, deviceId: deviceId })
    })
      .then(function (data) {
        var msg = currentLang === "en"
          ? "Reward claimed! Code: " + data.code + " — show it at the counter."
          : "Recompensa revendicata! Cod: " + data.code + " — aratat-la casa.";
        showMessage(msg, "ok");
        loadCard();
      })
      .catch(function (err) {
        showMessage(err.message, "err");
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    currentLang = getStoredLang();
    applyLanguage(currentLang);

    document.querySelectorAll(".lang-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyLanguage(btn.getAttribute("data-lang"));
      });
    });

    if (btnLinkPhone) btnLinkPhone.addEventListener("click", linkPhone);
    if (btnRedeem) btnRedeem.addEventListener("click", redeem);

    loadCard();
  });
})();
