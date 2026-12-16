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
  var loyaltyTimer = null;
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
  var surpriseSecret = document.getElementById("surprise-secret");
  var offerFields = document.getElementById("offer-fields");
  var surpriseSavedAt = document.getElementById("surprise-saved-at");
  var surpriseSecretField = document.getElementById("surprise-secret-field");
  var surpriseSecretHint = document.getElementById("surprise-secret-hint");
  var reducereNote = document.getElementById("reducere-note");
  // Fidelitate
  var loyaltyPanel = document.getElementById("loyalty-panel");
  var loyaltySearch = document.getElementById("loyalty-search");
  var loyaltyStatus = document.getElementById("loyalty-status");
  var loyaltyScanQrBtn = document.getElementById("loyalty-scan-qr");
  var loyaltyQrWrap = document.getElementById("loyalty-qr-wrap");
  var loyaltyQrReader = document.getElementById("loyalty-qr-reader");
  var loyaltyScanQrClose = document.getElementById("loyalty-scan-qr-close");
  var loyaltyMessage = document.getElementById("loyalty-message");
  var loyaltyStats = document.getElementById("loyalty-stats");
  var loyaltyList = document.getElementById("loyalty-list");
  var loyaltyRefreshBtn = document.getElementById("refresh-loyalty-btn");
  var loyaltyQrScanner = null;
  var loyaltyQrScannerRunning = false;
  var selectedCardId = "";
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

  function stripHtml(html) {
    var tmp = document.createElement("div");
    tmp.innerHTML = String(html == null ? "" : html);
    var brs = tmp.getElementsByTagName("br");
    for (var i = brs.length - 1; i >= 0; i--) {
      brs[i].parentNode.replaceChild(document.createTextNode("\n"), brs[i]);
    }
    return (tmp.textContent || tmp.innerText || "").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
  }

  function initRtEditor(area) {
    if (!area) {
      return null;
    }
    var root = area.closest(".rt-editor") || area.parentNode;
    var toolbar = root ? root.querySelector(".rt-toolbar") : null;
    var preview = root ? root.querySelector("[data-preview]") : null;

    function getAlign() {
      var a = area.style.textAlign;
      return a === "center" || a === "left" ? a : "";
    }

    function setEmptyClass() {
      var bare = area.innerHTML.replace(/<br\s*\/?>/i, "").replace(/&nbsp;/g, "").trim();
      area.classList.toggle("is-empty", bare === "");
    }

    function updatePreview() {
      setEmptyClass();
      if (!preview) {
        return;
      }
      preview.innerHTML = sanitizeOfferHtml(area.innerHTML);
      preview.style.textAlign = getAlign();
      preview.hidden = area.classList.contains("is-empty");
    }

    var editor = {
      area: area,
      getContent: function () {
        var inner = sanitizeOfferHtml(area.innerHTML);
        var align = getAlign();
        if (align) {
          return '<div style="text-align: ' + align + '">' + inner + "</div>";
        }
        return inner;
      },
      setContent: function (html) {
        var raw = String(html == null ? "" : html);
        var align = "";
        var probe = document.createElement("div");
        probe.innerHTML = raw;
        if (
          probe.childNodes.length === 1 &&
          probe.firstElementChild &&
          probe.firstElementChild.tagName === "DIV" &&
          probe.firstElementChild.style.textAlign
        ) {
          var ta = probe.firstElementChild.style.textAlign;
          if (ta === "center" || ta === "left") {
            align = ta;
            raw = probe.firstElementChild.innerHTML;
          }
        }
        area.innerHTML = sanitizeOfferHtml(raw);
        area.style.textAlign = align;
        updatePreview();
      },
      updatePreview: updatePreview
    };

    if (toolbar) {
      toolbar.addEventListener("mousedown", function (e) {
        if (e.target && e.target.closest && e.target.closest("button")) {
          e.preventDefault();
        }
      });
      toolbar.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("button[data-cmd]") : null;
        if (!btn) {
          return;
        }
        applyRtCommand(editor, btn.getAttribute("data-cmd"), btn.getAttribute("data-val"));
      });
    }

    area.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        document.execCommand("insertLineBreak");
        updatePreview();
      }
    });

    area.addEventListener("input", updatePreview);

    area.addEventListener("paste", function (e) {
      e.preventDefault();
      var dt = e.clipboardData || window.clipboardData;
      var text = dt ? dt.getData("text/plain") : "";
      var lines = String(text || "").split(/\r?\n/);
      var html = lines.map(escapeHtml).join("<br>");
      document.execCommand("insertHTML", false, html);
      updatePreview();
    });

    area.addEventListener("blur", updatePreview);
    setEmptyClass();
    return editor;
  }

  function wrapRtSelection(tag, styleCss) {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) {
      return;
    }
    var range = sel.getRangeAt(0);
    var el = document.createElement(tag);
    el.setAttribute("style", styleCss);
    try {
      range.surroundContents(el);
    } catch (err) {
      var frag = range.extractContents();
      el.appendChild(frag);
      range.insertNode(el);
    }
    var newRange = document.createRange();
    newRange.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(newRange);
  }

  function unwrapRtFontSize() {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) {
      return;
    }
    var range = sel.getRangeAt(0);
    var root = range.commonAncestorContainer;
    if (root.nodeType === 3) {
      root = root.parentNode;
    }
    var list = [];
    if (root && root.tagName === "SPAN") {
      list.push(root);
    }
    if (root && root.querySelectorAll) {
      var spans = root.querySelectorAll("span");
      for (var i = 0; i < spans.length; i++) {
        list.push(spans[i]);
      }
    }
    list.forEach(function (span) {
      if (!span.getAttribute("style")) {
        return;
      }
      var parts = span
        .getAttribute("style")
        .split(";")
        .map(function (p) {
          return p.trim();
        })
        .filter(Boolean)
        .filter(function (p) {
          return p.toLowerCase().indexOf("font-size") !== 0;
        });
      if (parts.length) {
        span.setAttribute("style", parts.join("; "));
      } else {
        span.removeAttribute("style");
      }
      if (!span.getAttribute("style") && !span.attributes.length) {
        var parent = span.parentNode;
        while (span.firstChild) {
          parent.insertBefore(span.firstChild, span);
        }
        parent.removeChild(span);
      }
    });
  }

  function applyRtCommand(editor, cmd, val) {
    if (!editor) {
      return;
    }
    var area = editor.area;
    area.focus();
    if (cmd === "bold" || cmd === "italic" || cmd === "underline") {
      try {
        document.execCommand("styleWithCSS", false, false);
      } catch (e) {}
      document.execCommand(cmd, false, null);
    } else if (cmd === "foreColor") {
      wrapRtSelection("span", "color: " + val);
    } else if (cmd === "size") {
      if (val === "normal") {
        unwrapRtFontSize();
      } else if (val === "large") {
        wrapRtSelection("span", "font-size: 1.4em");
      } else {
        wrapRtSelection("span", "font-size: 1.9em");
      }
    } else if (cmd === "justifyLeft") {
      area.style.textAlign = "left";
    } else if (cmd === "justifyCenter") {
      area.style.textAlign = "center";
    }
    editor.updatePreview();
  }

  var rtOfferRo = initRtEditor(document.getElementById("surprise-offer-ro"));
  var rtOfferEn = initRtEditor(document.getElementById("surprise-offer-en"));
  var rtDetailsRo = initRtEditor(document.getElementById("surprise-details-ro"));
  var rtDetailsEn = initRtEditor(document.getElementById("surprise-details-en"));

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
    return ((item.symbol ? item.symbol + " " : "") + stripHtml(item.prizeRo || "")).trim();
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
      html += "<td>" + escapeHtml(item.symbol ? item.symbol + " " : "") + escapeHtml(stripHtml(item.prizeRo)) + "</td>";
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
    activeTab = tab === "codes" ? "codes" : tab === "surprise" ? "surprise" : tab === "loyalty" ? "loyalty" : "menu";
    document.querySelectorAll(".admin-tab").forEach(function (btn) {
      var isActive = btn.getAttribute("data-tab") === activeTab;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });
    if (activeTab !== "codes") {
      stopQrScanner();
    }
    if (activeTab !== "loyalty") {
      stopLoyaltyQrScanner();
    }
    menuPanel.hidden = activeTab !== "menu";
    codesPanel.hidden = activeTab !== "codes";
    surprisePanel.hidden = activeTab !== "surprise";
    loyaltyPanel.hidden = activeTab !== "loyalty";

    if (activeTab === "loyalty") {
      if (window.location.hash !== "#loyalty") {
        history.replaceState(null, "", "#loyalty");
      }
      loadLoyaltyCards();
      return;
    }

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
        if (rtOfferRo) {
          rtOfferRo.setContent((data && data.offerRo) || "");
        }
        if (rtOfferEn) {
          rtOfferEn.setContent((data && data.offerEn) || "");
        }
        if (rtDetailsRo) {
          rtDetailsRo.setContent((data && data.detailsRo) || "");
        }
        if (rtDetailsEn) {
          rtDetailsEn.setContent((data && data.detailsEn) || "");
        }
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

  // ========================================================================
  // FIDELITATE — admin
  // ========================================================================

  function showLoyaltyMessage(text, type) {
    if (!loyaltyMessage) return;
    loyaltyMessage.textContent = text;
    loyaltyMessage.className = "message " + (type === "err" ? "err" : "ok");
    loyaltyMessage.hidden = false;
    setTimeout(function () { loyaltyMessage.hidden = true; }, 4000);
  }

  function loadLoyaltyCards() {
    if (!loyaltyPanel) return;
    var q = loyaltySearch ? loyaltySearch.value.trim() : "";
    var status = loyaltyStatus ? loyaltyStatus.value : "all";
    var url = "/api/loyalty/cards?status=" + encodeURIComponent(status) + "&q=" + encodeURIComponent(q);
    loyaltyList.innerHTML = '<p class="muted">Se încarcă...</p>';
    api(url)
      .then(function (data) {
        renderLoyaltyCards(data);
      })
      .catch(function (err) {
        loyaltyList.innerHTML = '<p class="error-msg">' + escapeHtml(err.message) + "</p>";
      });
  }

  function renderLoyaltyCards(data) {
    var cards = (data && data.cards) || [];
    if (loyaltyStats) {
      loyaltyStats.innerHTML = '<span class="stat"><strong>' + cards.length + "</strong> carduri</span>";
    }
    if (!cards.length) {
      loyaltyList.innerHTML = '<p class="muted">Niciun card găsit.</p>';
      return;
    }
    var html = '<div class="codes-table-wrap"><table class="codes-table"><thead><tr>' +
      "<th>ID card</th><th>Telefon</th><th>Nume</th><th>Stamp-uri</th><th>Premii</th><th>Ultima stampă</th><th>Acțiuni</th>" +
      "</tr></thead><tbody>";
    cards.forEach(function (card) {
      var isHighlight = selectedCardId && String(card.cardId || "").toUpperCase() === selectedCardId;
      var stamps = Number(card.stamps || 0);
      var needed = 5;
      var canRedeem = stamps >= needed;
      html += '<tr class="' + (isHighlight ? "is-highlighted" : "") + '">';
      html += '<td><code class="code-text">' + escapeHtml(card.cardId) + "</code></td>";
      html += '<td>' + escapeHtml(card.phone || "—") + "</td>";
      html += '<td>' + escapeHtml(card.customerName || "—") + "</td>";
      html += '<td>' + stamps + " / " + needed + "</td>";
      html += '<td>' + Number(card.rewardsEarned || 0) + " câstigate / " + Number(card.rewardsRedeemed || 0) + " folosite</td>";
      html += '<td class="nowrap">' + escapeHtml(formatDate(card.lastStampAt || card.createdAt)) + "</td>";
      html += '<td class="actions-cell">';
      html += '<button type="button" class="btn btn-primary btn-sm js-loyalty-stamp" data-cardid="' + escapeHtml(card.cardId) + '" data-deviceid="' + escapeHtml(card.deviceId || "") + '">+1 stampă</button> ';
      if (canRedeem) {
        html += '<button type="button" class="btn btn-outline btn-sm js-loyalty-redeem" data-cardid="' + escapeHtml(card.cardId) + '" data-deviceid="' + escapeHtml(card.deviceId || "") + '">Împlăsește recompensa</button>';
      } else {
        html += '<button type="button" class="btn btn-ghost btn-sm" disabled>Stamp-uri insuf.</button>';
      }
      html += '<button type="button" class="btn btn-ghost btn-sm js-loyalty-transfer" data-cardid="' + escapeHtml(card.cardId) + '" data-deviceid="' + escapeHtml(card.deviceId || "") + '" data-phone="' + escapeHtml(card.phone || "") + '">Reset dispozitiv</button>';
      html += '</td>';
      html += '</tr>';
    });
    html += "</tbody></table>";
    loyaltyList.innerHTML = html + "</div>";

    if (selectedCardId) {
      var row = loyaltyList.querySelector("tr.is-highlighted");
      if (row && row.scrollIntoView) {
        row.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
  }

  function addLoyaltyStamp(cardId, deviceId) {
    if (!cardId) return;
    api("/api/loyalty/stamp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: cardId, deviceId: deviceId || "", staffNote: "Adaugat manual din admin" })
    })
      .then(function () {
        showToast("Stampă adăugată!");
        loadLoyaltyCards();
      })
      .catch(function (err) {
        showToast(err.message);
      });
  }

  function redeemLoyaltyReward(cardId, deviceId) {
    if (!cardId || !deviceId) {
      showLoyaltyMessage("Cardul sau dispozitivul lipsă.", "err");
      return;
    }
    if (!confirm("Împlăsești recompensa pentru cardul " + cardId + "? Stamp-urile se vor reseta.")) {
      return;
    }
    api("/api/loyalty/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: cardId, deviceId: deviceId })
    })
      .then(function (data) {
        showLoyaltyMessage("Recompensă reivindicată! Cod: " + data.code, "ok");
        loadLoyaltyCards();
      })
      .catch(function (err) {
        showLoyaltyMessage(err.message, "err");
      });
  }

  function transferDevice(cardId, oldDeviceId, phone) {
    if (!cardId || !phone) {
      showLoyaltyMessage("Cardul sau telefonul lipsă.", "err");
      return;
    }
    var newDeviceId = prompt("Introdu noul ID de dispozitiv (sau lasă gol pentru a genera unul):");
    if (newDeviceId === null) return;
    newDeviceId = String(newDeviceId || "").trim();
    if (!newDeviceId) {
      newDeviceId = "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
    }
    api("/api/loyalty/card/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: cardId, deviceId: newDeviceId, phone: phone })
    })
      .then(function () {
        showLoyaltyMessage("Dispozitivul a fost resetat pentru cardul " + cardId, "ok");
        loadLoyaltyCards();
      })
      .catch(function (err) {
        showLoyaltyMessage(err.message, "err");
      });
  }

  function stopLoyaltyQrScanner() {
    if (loyaltyQrWrap) {
      loyaltyQrWrap.hidden = true;
    }
    if (!loyaltyQrScanner) {
      loyaltyQrScannerRunning = false;
      return;
    }
    var scanner = loyaltyQrScanner;
    loyaltyQrScanner = null;
    loyaltyQrScannerRunning = false;
    scanner.stop().then(function () {
      try { scanner.clear(); } catch (e) {}
    }).catch(function () {
      try { scanner.clear(); } catch (e) {}
    });
  }

  function startLoyaltyQrScanner() {
    if (!loyaltyQrWrap || !loyaltyQrReader) return;
    if (!window.Html5Qrcode) {
      showToast("Scannerul QR nu este disponibil.");
      return;
    }
    loyaltyQrWrap.hidden = false;
    if (loyaltyQrScannerRunning) return;
    loyaltyQrScanner = new window.Html5Qrcode("loyalty-qr-reader");
    loyaltyQrScannerRunning = true;
    var handled = false;
    loyaltyQrScanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 240, height: 240 } },
      function (decodedText) {
        if (handled) return;
        handled = true;
        stopLoyaltyQrScanner();
        var text = String(decodedText || "").trim();
        if (!text) {
          showLoyaltyMessage("QR gol.", "err");
          return;
        }
        var cardId = text.toUpperCase();
        if (!/^LOYAL-[A-Z0-9]+$/i.test(cardId)) {
          showLoyaltyMessage("QR nu contine un ID de card valid: " + escapeHtml(text), "err");
          return;
        }
        selectedCardId = cardId;
        if (loyaltySearch) loyaltySearch.value = cardId;
        if (loyaltyStatus) loyaltyStatus.value = "all";
        loadLoyaltyCards();
        showLoyaltyMessage("Card scanat: " + cardId, "ok");
      },
      function () {}
    ).catch(function (err) {
      loyaltyQrScanner = null;
      loyaltyQrScannerRunning = false;
      loyaltyQrWrap.hidden = true;
      showToast("Nu am putut porni camera: " + (err && err.message ? err.message : err));
    });
  }

  function saveSurpriseConfig() {
    var payload = {
      mode: currentSurpriseMode(),
      offerRo: rtOfferRo ? rtOfferRo.getContent() : "",
      offerEn: rtOfferEn ? rtOfferEn.getContent() : "",
      detailsRo: rtDetailsRo ? rtDetailsRo.getContent() : "",
      detailsEn: rtDetailsEn ? rtDetailsEn.getContent() : "",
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

  if (loyaltyRefreshBtn) {
    loyaltyRefreshBtn.addEventListener("click", loadLoyaltyCards);
  }
  if (loyaltySearch) {
    loyaltySearch.addEventListener("input", function () {
      clearTimeout(loyaltyTimer);
      loyaltyTimer = setTimeout(loadLoyaltyCards, 300);
    });
    loyaltySearch.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        clearTimeout(loyaltyTimer);
        loadLoyaltyCards();
      }
    });
  }
  if (loyaltyStatus) {
    loyaltyStatus.addEventListener("change", loadLoyaltyCards);
  }
  if (loyaltyScanQrBtn) {
    loyaltyScanQrBtn.addEventListener("click", startLoyaltyQrScanner);
  }
  if (loyaltyScanQrClose) {
    loyaltyScanQrClose.addEventListener("click", stopLoyaltyQrScanner);
  }
  if (loyaltyList) {
    loyaltyList.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var cardId = btn.getAttribute("data-cardid");
      var deviceId = btn.getAttribute("data-deviceid");
      var phone = btn.getAttribute("data-phone");
      if (btn.classList.contains("js-loyalty-stamp")) {
        addLoyaltyStamp(cardId, deviceId);
      } else if (btn.classList.contains("js-loyalty-redeem")) {
        redeemLoyaltyReward(cardId, deviceId);
      } else if (btn.classList.contains("js-loyalty-transfer")) {
        transferDevice(cardId, deviceId, phone);
      }
    });
  }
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
      tab: tab === "codes" ? "codes" : tab === "surprise" ? "surprise" : tab === "loyalty" ? "loyalty" : "menu",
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
