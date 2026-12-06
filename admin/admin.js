(function () {
  "use strict";

  if (window.location.protocol === "file:") {
    document.body.innerHTML =
      '<div class="auth-wrap"><div class="card auth-card">' +
      "<h1>Admin local</h1>" +
      '<p class="muted">Pentru actualizarea meniului rulează serverul local din folderul proiectului:</p>' +
      "<p><code>npm start</code></p>" +
      '<p><a href="http://localhost:3000/admin">Deschide http://localhost:3000/admin</a></p>' +
      "</div></div>";
    return;
  }

  var state = { categories: [], products: [] };
  var toastTimer = null;
  var codesTimer = null;
  var activeTab = "menu";

  var loginView = document.getElementById("login-view");
  var adminView = document.getElementById("admin-view");
  var loginForm = document.getElementById("login-form");
  var loginError = document.getElementById("login-error");
  var categoriesList = document.getElementById("categories-list");
  var toastEl = document.getElementById("toast");
  var menuPanel = document.getElementById("menu-panel");
  var codesPanel = document.getElementById("codes-panel");
  var surprisePanel = document.getElementById("surprise-panel");
  var surpriseOfferRo = document.getElementById("surprise-offer-ro");
  var surpriseOfferEn = document.getElementById("surprise-offer-en");
  var surpriseSecret = document.getElementById("surprise-secret");
  var offerFields = document.getElementById("offer-fields");
  var surpriseSavedAt = document.getElementById("surprise-saved-at");
  var surpriseSecretField = document.getElementById("surprise-secret-field");
  var surpriseSecretHint = document.getElementById("surprise-secret-hint");
  var reducereNote = document.getElementById("reducere-note");
  var codesList = document.getElementById("codes-list");
  var codesStats = document.getElementById("codes-stats");
  var codesSearch = document.getElementById("codes-search");
  var codesStatus = document.getElementById("codes-status");
  var codeValidation = document.getElementById("code-validation");
  var scanQrBtn = document.getElementById("scan-qr-btn");
  var qrScanWrap = document.getElementById("qr-scan-wrap");
  var qrReader = document.getElementById("qr-reader");
  var scanQrClose = document.getElementById("scan-qr-close");
  var highlightedCode = "";
  var validationCode = "";
  var qrScanner = null;
  var qrScannerRunning = false;

  var modalBackdrop = document.getElementById("modal-backdrop");
  var modalTitle = document.getElementById("modal-title");
  var productForm = document.getElementById("product-form");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, 2600);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function api(url, options) {
    return fetch(url, options).then(function (res) {
      if (res.status === 401) {
        showLogin();
        throw new Error("Neautentificat");
      }
      return res.json().then(function (data) {
        if (!res.ok) {
          throw new Error(data.error || "Eroare server");
        }
        return data;
      });
    });
  }

  function showLogin() {
    stopQrScanner();
    loginView.hidden = false;
    adminView.hidden = true;
  }

  function showAdmin() {
    loginView.hidden = true;
    adminView.hidden = false;
    loadProducts();

    var hashState = parseHashState();
    if (hashState.tab === "codes") {
      if (hashState.code) {
        codesSearch.value = hashState.code;
        highlightedCode = hashState.code;
        validationCode = hashState.code;
      }
      switchTab("codes", { code: hashState.code });
    } else {
      switchTab(hashState.tab);
    }
  }

  function loadProducts() {
    api("/api/products")
      .then(function (data) {
        if (!data || !Array.isArray(data.categories) || !Array.isArray(data.products)) {
          throw new Error("Structură invalidă a meniului");
        }
        state = data;
        populateCategorySelect();
        renderCategories();
      })
      .catch(function (err) {
        showToast(err.message);
      });
  }

  function saveAll(message) {
    return api("/api/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state)
    }).then(function () {
      showToast(message || "Salvat!");
      renderCategories();
    });
  }

  function populateCategorySelect() {
    var sel = document.getElementById("prod-category");
    sel.innerHTML = state.categories
      .map(function (c) {
        return '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.name) + "</option>";
      })
      .join("");
  }

  function renderCategories() {
    var html = "";
    state.categories.forEach(function (cat) {
      var items = state.products.filter(function (p) {
        return p.category === cat.id;
      });

      html += '<section class="card category-card">';
      html += '<h3 class="category-title">' + escapeHtml(cat.name) + " (" + items.length + ")</h3>";
      html += '<div class="product-list">';

      if (!items.length) {
        html += '<p class="muted">Niciun produs în această categorie.</p>';
      }

      items.forEach(function (p) {
        var isOut = p.available === false;
        html += '<div class="product-row' + (isOut ? " is-out" : "") + '" data-id="' + escapeHtml(p.id) + '">';
        html += '<div class="product-info">';
        html += '<div class="product-name">' + escapeHtml(p.name) + (isOut ? " · (Stoc epuizat)" : "") + "</div>";
        html += '<div class="product-sub">' + escapeHtml(p.weight || "") + (p.image ? " · 📷 Poză" : "") + "</div>";
        html += "</div>";

        html += '<div class="product-controls">';
        html += '<div class="price-box">';
        html += '<input type="number" class="price-input" step="0.5" min="0" value="' + escapeHtml(p.price) + '" aria-label="Preț">';
        html += "<span>lei</span>";
        html += "</div>";
        html += '<button type="button" class="btn btn-primary btn-sm js-save-price">Salvează</button>';
        html += '<label class="stock-toggle"><input type="checkbox" class="js-toggle-out"' + (isOut ? " checked" : "") + "> Epuizat</label>";
        html += '<button type="button" class="btn btn-ghost btn-sm js-edit">Editează</button>';
        html += '<button type="button" class="btn btn-danger btn-sm js-delete">Șterge</button>';
        html += "</div>";
        html += "</div>";
      });

      html += "</div></section>";
    });
    categoriesList.innerHTML = html;
  }

  function formatDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString("ro-RO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function clearCodeValidation() {
    if (!codeValidation) return;
    codeValidation.hidden = true;
    codeValidation.className = "code-validation";
    codeValidation.innerHTML = "";
  }

  function prizeLabel(item) {
    if (!item) return "";
    return ((item.symbol ? item.symbol + " " : "") + (item.prizeRo || "")).trim();
  }

  function showCodeValidation(type, code, match) {
    if (!codeValidation) return;

    var cls = "code-validation";
    var html = "";

    if (type === "valid") {
      var prize = prizeLabel(match);
      cls += " code-validation-valid";
      html += '<div class="cv-badge-icon" aria-hidden="true">✓</div>';
      html += '<div class="cv-body">';
      html += '<div class="cv-title">VALID — Cod valid și neutilizat!</div>';
      if (code) {
        html += '<div class="cv-code-tag">Cod: <code>' + escapeHtml(code) + '</code></div>';
      }
      if (prize) {
        html += '<div class="cv-prize">Premiu: <strong>' + escapeHtml(prize) + '</strong></div>';
      }
      if (match && match.ref) {
        html += '<div class="cv-detail">Sursă (ref): <strong>' + escapeHtml(match.ref) + "</strong></div>";
      }
      html += '<div class="cv-actions">';
      html +=
        '<button type="button" class="btn cv-validate-btn js-validate-code" data-code="' +
        escapeHtml(code) +
        '">Validează acum</button>';
      html += '</div>';
      html += '</div>';
    } else if (type === "used") {
      cls += " code-validation-used";
      html += '<div class="cv-badge-icon" aria-hidden="true">!</div>';
      html += '<div class="cv-body">';
      html += '<div class="cv-title">UTILIZAT — Acest cod a fost deja folosit!</div>';
      if (code) {
        html += '<div class="cv-code-tag">Cod: <code>' + escapeHtml(code) + '</code></div>';
      }
      html +=
        '<div class="cv-detail">Validat la: <strong>' +
        escapeHtml(match && match.usedAt ? formatDate(match.usedAt) : "dată necunoscută") +
        '</strong></div>';
      var usedPrize = prizeLabel(match);
      if (usedPrize) {
        html += '<div class="cv-prize">Premiu: <strong>' + escapeHtml(usedPrize) + '</strong></div>';
      }
      if (match && match.ref) {
        html += '<div class="cv-detail">Sursă (ref): <strong>' + escapeHtml(match.ref) + "</strong></div>";
      }
      html += '</div>';
    } else if (type === "invalid") {
      cls += " code-validation-invalid";
      html += '<div class="cv-badge-icon" aria-hidden="true">✕</div>';
      html += '<div class="cv-body">';
      html += '<div class="cv-title">INVALID — Cod inexistent sau fals!</div>';
      if (code) {
        html += '<div class="cv-detail">Cod verificat: <code>' + escapeHtml(code) + '</code></div>';
      }
      html += '</div>';
    } else {
      return;
    }

    codeValidation.className = cls;
    codeValidation.innerHTML = html;
    codeValidation.hidden = false;
  }

  function validateCode(code) {
    var upper = String(code || "").trim().toUpperCase();
    if (!upper) {
      clearCodeValidation();
      return;
    }

    api("/api/codes?status=all&q=" + encodeURIComponent(upper))
      .then(function (data) {
        if (validationCode !== upper) {
          return;
        }

        var rows = (data && data.codes) || [];
        var match = rows.filter(function (item) {
          return String(item.code || "").toUpperCase() === upper;
        })[0];

        if (!match) {
          showCodeValidation("invalid", upper);
        } else if (match.used) {
          showCodeValidation("used", upper, match);
        } else {
          showCodeValidation("valid", upper, match);
        }
      })
      .catch(function (err) {
        if (validationCode === upper) {
          clearCodeValidation();
          showToast(err.message);
        }
      });
  }

  function loadCodes() {
    var q = codesSearch.value.trim();
    var status = codesStatus.value;
    var url = "/api/codes?status=" + encodeURIComponent(status) + "&q=" + encodeURIComponent(q);
    codesList.innerHTML = '<p class="muted">Se încarcă...</p>';
    return api(url)
      .then(function (data) {
        renderCodes(data);
        if (validationCode) {
          validateCode(validationCode);
        } else {
          clearCodeValidation();
        }
      })
      .catch(function (err) {
        codesList.innerHTML = '<p class="error-msg">' + escapeHtml(err.message) + "</p>";
      });
  }

  function renderCodes(data) {
    var codes = (data && data.codes) || [];
    var stats = (data && data.stats) || { total: 0, used: 0, unused: 0 };

    codesStats.innerHTML =
      '<span class="stat"><strong>' + stats.total + "</strong> total</span>" +
      '<span class="stat stat-unused"><strong>' + stats.unused + "</strong> neutilizate</span>" +
      '<span class="stat stat-used"><strong>' + stats.used + "</strong> folosite</span>";

    if (!codes.length) {
      codesList.innerHTML = '<p class="muted">Niciun cod găsit.</p>';
      return;
    }

    var html =
      '<div class="codes-table-wrap"><table class="codes-table"><thead><tr>' +
      "<th>Cod</th><th>Premiu</th><th>Dispozitiv</th><th>Sursă (ref)</th><th>Generat</th><th>Apăsat WhatsApp</th><th>Status</th><th></th>" +
      "</tr></thead><tbody>";

    codes.forEach(function (item) {
      var isHighlight = highlightedCode && String(item.code || "").toUpperCase() === highlightedCode;
      html += '<tr class="' + (item.used ? "is-used" : "") + (isHighlight ? " is-highlighted" : "") + '">';
      html += '<td><code class="code-text">' + escapeHtml(item.code) + "</code></td>";
      html += "<td>" + escapeHtml(item.symbol ? item.symbol + " " : "") + escapeHtml(item.prizeRo) + "</td>";
      html += '<td class="device-cell">' + escapeHtml(item.device || "Necunoscut") + "</td>";
      html +=
        '<td class="ref-cell">' +
        (item.ref
          ? '<span class="ref-badge">' + escapeHtml(item.ref) + "</span>"
          : '<span class="muted">—</span>') +
        "</td>";
      html += '<td class="nowrap">' + escapeHtml(formatDate(item.createdAt)) + "</td>";
      html += '<td class="nowrap">' +
        (item.whatsappClickedAt
          ? escapeHtml(formatDate(item.whatsappClickedAt))
          : '<span class="muted">Neapăsat</span>') +
        "</td>";
      if (item.used) {
        html += '<td><span class="status-badge status-used">Folosit</span>';
        if (item.usedAt) {
          html += '<div class="muted small">' + escapeHtml(formatDate(item.usedAt)) + "</div>";
        }
        html += "</td>";
        html += '<td class="actions-cell"><span class="muted small">—</span></td>';
      } else {
        html += '<td><span class="status-badge status-unused">Neutilizat</span></td>';
        html +=
          '<td class="actions-cell"><button type="button" class="btn btn-primary btn-sm js-use-code" data-code="' +
          escapeHtml(item.code) +
          '">Marchează folosit</button></td>';
      }
      html += "</tr>";
    });

    html += "</tbody></table></div>";
    codesList.innerHTML = html;

    if (highlightedCode) {
      var highlightedRow = codesList.querySelector("tr.is-highlighted");
      if (highlightedRow && highlightedRow.scrollIntoView) {
        highlightedRow.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
  }

  function switchTab(tab, options) {
    options = options || {};
    activeTab = tab === "codes" ? "codes" : tab === "surprise" ? "surprise" : "menu";
    document.querySelectorAll(".admin-tab").forEach(function (btn) {
      var isActive = btn.getAttribute("data-tab") === activeTab;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });
    menuPanel.hidden = activeTab !== "menu";
    codesPanel.hidden = activeTab !== "codes";
    surprisePanel.hidden = activeTab !== "surprise";

    if (activeTab === "codes") {
      var targetHash = options.code
        ? "#codes?code=" + encodeURIComponent(options.code)
        : "#codes";
      if (window.location.hash !== targetHash) {
        history.replaceState(null, "", targetHash);
      }
      loadCodes();
      return;
    }

    stopQrScanner();

    if (activeTab === "surprise") {
      if (window.location.hash !== "#surprise") {
        history.replaceState(null, "", "#surprise");
      }
      loadSurpriseConfig();
      return;
    }

    if (window.location.hash) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  function currentSurpriseMode() {
    var checked = document.querySelector('input[name="surprise-mode"]:checked');
    return checked ? checked.value : "joc";
  }

  function toggleOfferFields() {
    var mode = currentSurpriseMode();
    if (offerFields) {
      offerFields.hidden = mode === "joc";
    }
    if (surpriseSecretField) {
      surpriseSecretField.hidden = mode !== "gratuit";
    }
    if (surpriseSecretHint) {
      surpriseSecretHint.hidden = mode !== "gratuit";
    }
    if (reducereNote) {
      reducereNote.hidden = mode !== "reducere";
    }
  }

  function loadSurpriseConfig() {
    api("/api/surprise/config")
      .then(function (data) {
        var mode = data && data.mode ? data.mode : "joc";
        var radio = document.querySelector('input[name="surprise-mode"][value="' + mode + '"]');
        if (radio) {
          radio.checked = true;
        }
        surpriseOfferRo.value = (data && data.offerRo) || "";
        surpriseOfferEn.value = (data && data.offerEn) || "";
        surpriseSecret.value = (data && data.secretWord) || "";
        surpriseSavedAt.textContent =
          data && data.updatedAt
            ? "Ultima salvare: " + formatDate(data.updatedAt)
            : "Nicio salvare încă. Mod implicit: joc.";
        toggleOfferFields();
      })
      .catch(function (err) {
        showToast(err.message);
      });
  }

  function saveSurpriseConfig() {
    var payload = {
      mode: currentSurpriseMode(),
      offerRo: surpriseOfferRo.value.trim(),
      offerEn: surpriseOfferEn.value.trim(),
      secretWord: surpriseSecret.value.trim()
    };

    api("/api/surprise/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(function (data) {
        showToast("Configurația surprizei a fost salvată!");
        if (data && data.updatedAt) {
          surpriseSavedAt.textContent = "Ultima salvare: " + formatDate(data.updatedAt);
        }
      })
      .catch(function (err) {
        showToast(err.message);
      });
  }

  function openModal(product) {
    document.getElementById("prod-id").value = product ? product.id : "";
    document.getElementById("prod-name").value = product ? product.name : "";
    document.getElementById("prod-category").value = product ? product.category : (state.categories[0] ? state.categories[0].id : "");
    document.getElementById("prod-price").value = product ? product.price : "";
    document.getElementById("prod-weight").value = product ? product.weight || "" : "";
    document.getElementById("prod-desc").value = product ? product.description || "" : "";
    document.getElementById("prod-allergens").value = product ? product.allergens || "" : "";
    document.getElementById("prod-allergens-en").value = product ? product.allergensEn || "" : "";
    document.getElementById("prod-image").value = product ? product.image || "" : "";
    document.getElementById("prod-unavailable").checked = product ? product.available === false : false;
    modalTitle.textContent = product ? "Editează produs" : "Adaugă produs nou";
    modalBackdrop.hidden = false;
  }

  function closeModal() {
    modalBackdrop.hidden = true;
  }

  categoriesList.addEventListener("click", function (e) {
    var row = e.target.closest(".product-row");
    if (!row) return;
    var id = row.getAttribute("data-id");
    var prod = state.products.find(function (p) { return p.id === id; });
    if (!prod) return;

    if (e.target.classList.contains("js-save-price")) {
      var val = Number(row.querySelector(".price-input").value);
      if (isNaN(val) || val < 0) {
        showToast("Preț invalid");
        return;
      }
      prod.price = val;
      saveAll("Preț actualizat!");
    } else if (e.target.classList.contains("js-edit")) {
      openModal(prod);
    } else if (e.target.classList.contains("js-delete")) {
      if (confirm('Ștergi produsul "' + prod.name + '"?')) {
        state.products = state.products.filter(function (p) { return p.id !== id; });
        saveAll("Produs șters!");
      }
    }
  });

  categoriesList.addEventListener("change", function (e) {
    if (!e.target.classList.contains("js-toggle-out")) return;
    var row = e.target.closest(".product-row");
    var id = row.getAttribute("data-id");
    var prod = state.products.find(function (p) { return p.id === id; });
    if (!prod) return;
    prod.available = !e.target.checked;
    saveAll(prod.available ? "Produs disponibil" : "Marcat ca stoc epuizat");
  });

  document.getElementById("add-product-btn").addEventListener("click", function () {
    openModal(null);
  });

  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal-cancel").addEventListener("click", closeModal);

  document.getElementById("prod-file").addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var fd = new FormData();
    fd.append("image", file);
    fetch("/api/upload", { method: "POST", body: fd })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.error) throw new Error(data.error);
        document.getElementById("prod-image").value = data.path;
        showToast("Poză încărcată în " + data.path);
      })
      .catch(function (err) {
        showToast(err.message);
      });
  });

  productForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var id = document.getElementById("prod-id").value;
    var payload = {
      id: id || "prod-" + Date.now(),
      category: document.getElementById("prod-category").value,
      name: document.getElementById("prod-name").value.trim(),
      nameEn: document.getElementById("prod-name").value.trim(),
      price: Number(document.getElementById("prod-price").value),
      weight: document.getElementById("prod-weight").value.trim(),
      description: document.getElementById("prod-desc").value.trim(),
      descriptionEn: document.getElementById("prod-desc").value.trim(),
      allergens: document.getElementById("prod-allergens").value.trim(),
      allergensEn: document.getElementById("prod-allergens-en").value.trim(),
      image: document.getElementById("prod-image").value.trim(),
      available: !document.getElementById("prod-unavailable").checked
    };

    if (id) {
      var idx = state.products.findIndex(function (p) { return p.id === id; });
      if (idx !== -1) {
        state.products[idx] = Object.assign({}, state.products[idx], payload);
      }
    } else {
      state.products.push(payload);
    }

    saveAll(id ? "Produs actualizat!" : "Produs adăugat!").then(closeModal);
  });

  document.querySelectorAll(".admin-tab").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchTab(btn.getAttribute("data-tab"));
    });
  });

  window.addEventListener("hashchange", function () {
    if (adminView.hidden) {
      return;
    }

    var hashState = parseHashState();
    if (hashState.tab === "codes") {
      if (hashState.code) {
        codesSearch.value = hashState.code;
        highlightedCode = hashState.code;
        validationCode = hashState.code;
      } else {
        highlightedCode = "";
        validationCode = "";
      }
      switchTab("codes", { code: hashState.code });
    } else {
      switchTab(hashState.tab);
    }
  });

  document.getElementById("refresh-codes-btn").addEventListener("click", loadCodes);

  document.getElementById("refresh-surprise-btn").addEventListener("click", loadSurpriseConfig);
  document.getElementById("surprise-save-btn").addEventListener("click", saveSurpriseConfig);
  document.querySelectorAll('input[name="surprise-mode"]').forEach(function (radio) {
    radio.addEventListener("change", toggleOfferFields);
  });
  codesStatus.addEventListener("change", loadCodes);
  codesSearch.addEventListener("input", function () {
    var raw = codesSearch.value.trim().toUpperCase();
    if (raw) {
      highlightedCode = raw;
      validationCode = raw;
    } else {
      highlightedCode = "";
      validationCode = "";
      clearCodeValidation();
    }
    clearTimeout(codesTimer);
    codesTimer = setTimeout(loadCodes, 300);
  });
  codesSearch.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(codesTimer);
      loadCodes();
    }
  });

  codesList.addEventListener("click", function (e) {
    var btn = e.target.closest(".js-use-code");
    if (!btn) return;
    var code = btn.getAttribute("data-code");
    if (!confirm('Marchezi codul "' + code + '" ca folosit? Nu va mai putea fi revendicat.')) {
      return;
    }
    btn.disabled = true;
    api("/api/codes/" + encodeURIComponent(code) + "/use", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    })
      .then(function () {
        showToast("Cod marcat ca folosit.");
        loadCodes();
      })
      .catch(function (err) {
        showToast(err.message);
        btn.disabled = false;
      });
  });

  if (codeValidation) {
    codeValidation.addEventListener("click", function (e) {
      var btn = e.target.closest(".js-validate-code");
      if (!btn) return;

      var code = String(btn.getAttribute("data-code") || "").trim().toUpperCase();
      if (!code) return;

      if (!confirm('Validezi codul "' + code + '"? Va fi marcat ca folosit și nu va mai putea fi revendicat.')) {
        return;
      }

      btn.disabled = true;
      api("/api/codes/" + encodeURIComponent(code) + "/use", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      })
        .then(function () {
          showToast("Cod validat cu succes!");
          return loadCodes();
        })
        .catch(function (err) {
          showToast(err.message);
          return loadCodes();
        });
    });
  }

  function parseHashState() {
    var raw = window.location.hash.replace(/^#/, "");
    if (!raw) {
      return { tab: "menu", code: "" };
    }

    var queryIndex = raw.indexOf("?");
    var tab = queryIndex === -1 ? raw : raw.slice(0, queryIndex);
    var code = "";

    if (queryIndex !== -1) {
      try {
        var params = new URLSearchParams(raw.slice(queryIndex + 1));
        code = String(params.get("code") || "").trim().toUpperCase();
      } catch (e) {
        code = "";
      }
    }

    return {
      tab: tab === "codes" ? "codes" : tab === "surprise" ? "surprise" : "menu",
      code: code
    };
  }

  function extractCodeFromQrText(text) {
    var raw = String(text || "").trim();
    if (!raw) {
      return "";
    }

    try {
      var url = new URL(raw, window.location.href);
      var hash = url.hash || "";
      var queryIndex = hash.indexOf("?");
      if (queryIndex !== -1) {
        var params = new URLSearchParams(hash.slice(queryIndex + 1));
        var fromHash = String(params.get("code") || "").trim();
        if (fromHash) {
          return fromHash.toUpperCase();
        }
      }
    } catch (e) {
    }

    var match = raw.match(/CLEMI-[A-Z0-9]+-[A-Z0-9]+/i);
    if (match) {
      return match[0].toUpperCase();
    }

    if (/^[A-Z0-9][A-Z0-9-]*$/i.test(raw)) {
      return raw.toUpperCase();
    }

    return "";
  }

  function stopQrScanner() {
    if (qrScanWrap) {
      qrScanWrap.hidden = true;
    }

    if (!qrScanner) {
      qrScannerRunning = false;
      return;
    }

    var scanner = qrScanner;
    qrScanner = null;
    qrScannerRunning = false;

    scanner
      .stop()
      .then(function () {
        try {
          scanner.clear();
        } catch (e) {
        }
      })
      .catch(function () {
        try {
          scanner.clear();
        } catch (e) {
        }
      });
  }

  function applyScannedCode(code) {
    var clean = String(code || "").trim().toUpperCase();
    codesSearch.value = clean;
    codesStatus.value = "all";
    highlightedCode = clean;
    validationCode = clean;
    switchTab("codes", { code: clean });

    if (!clean) {
      showCodeValidation("invalid", "");
      return;
    }

    loadCodes();
    validateCode(clean);
  }

  function startQrScanner() {
    if (!qrScanWrap || !qrReader) {
      return;
    }

    if (!window.Html5Qrcode) {
      showToast("Scannerul QR nu este disponibil. Verifică conexiunea.");
      return;
    }

    qrScanWrap.hidden = false;
    if (qrScannerRunning) {
      return;
    }

    qrScanner = new window.Html5Qrcode("qr-reader");
    qrScannerRunning = true;
    var handled = false;

    qrScanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        function (decodedText) {
          if (handled) {
            return;
          }
          handled = true;

          var code = extractCodeFromQrText(decodedText);
          stopQrScanner();

          if (!code) {
            highlightedCode = "";
            validationCode = "";
            showCodeValidation("invalid", decodedText || "");
            return;
          }

          applyScannedCode(code);
        },
        function () {
        }
      )
      .catch(function (err) {
        qrScanner = null;
        qrScannerRunning = false;
        qrScanWrap.hidden = true;
        showToast("Nu am putut porni camera: " + (err && err.message ? err.message : err));
      });
  }

  if (scanQrBtn) {
    scanQrBtn.addEventListener("click", startQrScanner);
  }

  if (scanQrClose) {
    scanQrClose.addEventListener("click", stopQrScanner);
  }

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    loginError.hidden = true;
    var username = document.getElementById("login-user").value.trim();
    var password = document.getElementById("login-pass").value;

    fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username, password: password })
    })
      .then(function (res) {
        return res.json().then(function (d) {
          if (!res.ok) throw new Error(d.error || "Eroare autentificare");
          return d;
        });
      })
      .then(function () {
        showAdmin();
      })
      .catch(function (err) {
        loginError.textContent = err.message;
        loginError.hidden = false;
      });
  });

  document.getElementById("logout-btn").addEventListener("click", function () {
    fetch("/api/logout", { method: "POST" }).then(showLogin);
  });

  fetch("/api/auth/status")
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d.authenticated) {
        showAdmin();
      } else {
        showLogin();
      }
    })
    .catch(showLogin);
})();
