(function () {
  "use strict";

  var pageCache = new Map();
  var isFileProtocol = window.location.protocol === "file:";

  var FAQ_FILES = [
    "index.html",
    "inicio-de-sesion.html",
    "cuenta-y-extracciones.html",
    "depositos-en-efectivo.html",
    "transferencias.html",
    "transferencias-pull.html",
    "inversiones.html",
    "plazo-fijo-en-dolares.html",
    "pago-de-servicios.html",
    "tarjetas-de-debito.html",
    "tarjetas-de-credito.html",
    "tarjetas-de-credito-gestion.html",
    "pago-de-subte-visa-contactless.html",
    "seguros-coberturas.html",
    "seguros-gestion.html",
    "tenencias.html"
  ];

  // 1. Delegated accordion toggling (works across PJAX swaps and "Ver todas")
  function toggleAccordion(trigger) {
    var acc = trigger.closest(".faq-help_accordion");
    if (!acc) return;
    var answer = acc.querySelector(".faq-help_answer");
    if (!answer) return;

    var isOpen = acc.classList.toggle("is-open");
    trigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
    answer.setAttribute("aria-hidden", isOpen ? "false" : "true");
    answer.style.maxHeight = isOpen ? answer.scrollHeight + 48 + "px" : "0px";
  }

  function initAccordionDelegation() {
    var container = document.querySelector(".section_faq-help");
    if (!container) return;

    container.addEventListener("click", function (e) {
      var trigger = e.target.closest(".faq-help_question");
      if (trigger) {
        toggleAccordion(trigger);
      }
    });

    container.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      var trigger = e.target.closest(".faq-help_question");
      if (trigger) {
        e.preventDefault();
        toggleAccordion(trigger);
      }
    });

    window.addEventListener("resize", function () {
      document
        .querySelectorAll(".faq-help_accordion.is-open .faq-help_answer")
        .forEach(function (answer) {
          answer.style.maxHeight = answer.scrollHeight + 48 + "px";
        });
    });
  }

  // 2. Mobile hamburger menu
  function initMobileNav() {
    var btn = document.querySelector(".navbar_menu-button.w-nav-button");
    var nav = document.querySelector("nav.navbar_menu.w-nav-menu");
    if (!btn || !nav) return;

    function toggleMenu() {
      var isOpen = btn.classList.toggle("w--open");
      nav.classList.toggle("is-mobile-open", isOpen);
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      document.body.style.overflow = isOpen ? "hidden" : "";
    }

    btn.addEventListener("click", toggleMenu);
    btn.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleMenu();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 991 && btn.classList.contains("w--open")) {
        btn.classList.remove("w--open");
        nav.classList.remove("is-mobile-open");
        btn.setAttribute("aria-expanded", "false");
        document.body.style.overflow = "";
      }
    });
  }

  // 3. Seamless PJAX multi-page navigation (feels like one single page to users,
  //    while remaining 17 distinct <10,000-char HTML URLs for Copilot Studio)
  function normalizeKey(url) {
    try {
      var u = new URL(url, window.location.href);
      var parts = u.pathname.split("/");
      return parts[parts.length - 1] || "index.html";
    } catch (_) {
      return "index.html";
    }
  }

  function extractFromDocument(doc) {
    var content = doc.querySelector("#faq-page-content");
    var catSlot = doc.querySelector("#faq-cat-nav-slot");
    var tabsEl = doc.querySelector(".help-tabs");
    return {
      title: doc.title,
      tab: (content && content.getAttribute("data-page-tab")) || (tabsEl && tabsEl.getAttribute("data-active-tab")) || "faq",
      file: (content && content.getAttribute("data-page-file")) || "index.html",
      catNavHtml: catSlot ? catSlot.innerHTML : "",
      contentHtml: content ? content.innerHTML : ""
    };
  }

  function cacheCurrentPage() {
    var key = normalizeKey(window.location.href);
    pageCache.set(key, extractFromDocument(document));
  }

  function fetchPageData(url) {
    var key = normalizeKey(url);
    if (pageCache.has(key)) {
      return Promise.resolve(pageCache.get(key));
    }
    return fetch(url, { credentials: "same-origin" })
      .then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.text();
      })
      .then(function (htmlText) {
        var parser = new DOMParser();
        var doc = parser.parseFromString(htmlText, "text/html");
        var data = extractFromDocument(doc);
        pageCache.set(key, data);
        return data;
      });
  }

  function updateActiveTabs(tabName) {
    var tabsEl = document.querySelector(".help-tabs");
    if (tabsEl) tabsEl.setAttribute("data-active-tab", tabName);
    document.querySelectorAll(".help-tabs_menu .w-tab-link").forEach(function (link) {
      var isCur = link.getAttribute("data-tab-target") === tabName;
      link.classList.toggle("w--current", isCur);
      link.setAttribute("aria-selected", isCur ? "true" : "false");
    });
  }

  function swapToPage(url, pushHistory, scrollToSection) {
    var contentEl = document.querySelector("#faq-page-content");
    var catSlotEl = document.querySelector("#faq-cat-nav-slot");
    if (!contentEl || !catSlotEl) {
      window.location.href = url;
      return;
    }

    contentEl.classList.add("is-loading");
    fetchPageData(url)
      .then(function (data) {
        document.title = data.title;
        updateActiveTabs(data.tab);
        catSlotEl.innerHTML = data.catNavHtml;
        contentEl.innerHTML = data.contentHtml;
        contentEl.setAttribute("data-page-file", data.file);
        contentEl.setAttribute("data-page-tab", data.tab);
        contentEl.classList.remove("is-loading");

        if (pushHistory && window.history && window.history.pushState) {
          window.history.pushState({ url: url }, data.title, url);
        }
        if (scrollToSection) {
          var sec = document.querySelector(".section_faq-help");
          if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      })
      .catch(function () {
        // Fallback to normal navigation if fetch fails (e.g., file:// restrictions)
        window.location.href = url;
      });
  }

  // 4. Optional on-demand "Ver todas (152)" view (triggered ONLY on explicit user click,
  //    never on page load, so crawlers never see >10k chars on any URL)
  function showAllFaqsUnified() {
    if (isFileProtocol) {
      alert("Para ver todas las categorías unificadas en una sola vista, abrí el sitio desde un servidor local (por ejemplo: python -m http.server 8080). También podés navegar normalmente haciendo clic en cada categoría.");
      return;
    }

    var contentEl = document.querySelector("#faq-page-content");
    if (!contentEl) return;

    contentEl.classList.add("is-loading");
    Promise.all(
      FAQ_FILES.map(function (file) {
        return fetchPageData("./" + file);
      })
    )
      .then(function (pages) {
        var parser = new DOMParser();
        var mergedGroups = [];
        var groupMap = new Map();

        pages.forEach(function (p) {
          var frag = parser.parseFromString(p.contentHtml, "text/html");
          var grid = frag.querySelector(".faq-help_grid");
          if (!grid) return;
          var groupTitle = grid.getAttribute("data-group-title") || p.file;
          var accs = Array.prototype.slice.call(grid.querySelectorAll(".faq-help_accordion"));
          if (!groupMap.has(groupTitle)) {
            var entry = { title: groupTitle, accordions: [] };
            groupMap.set(groupTitle, entry);
            mergedGroups.push(entry);
          }
          accs.forEach(function (a) {
            groupMap.get(groupTitle).accordions.push(a.outerHTML);
          });
        });

        var totalCount = mergedGroups.reduce(function (acc, g) {
          return acc + g.accordions.length;
        }, 0);

        var toolbar =
          '<div class="faq-unified-toolbar">' +
          '<input type="search" id="faq-unified-search" class="faq-unified-search" placeholder="Filtrar entre las ' +
          totalCount +
          ' preguntas frecuentes..." aria-label="Filtrar preguntas frecuentes">' +
          '<span id="faq-unified-count" class="faq-unified-count">Mostrando ' +
          totalCount +
          " de " +
          totalCount +
          " preguntas</span>" +
          "</div>";

        var gridsHtml = mergedGroups
          .map(function (g) {
            return (
              '<div class="w-layout-grid faq-help_grid" data-unified-group="true">' +
              '<div class="faq-help_list-heading"><h2 class="text-size-large text-weight-semibold">' +
              g.title +
              "</h2></div>" +
              g.accordions.join("") +
              "</div>"
            );
          })
          .join("");

        updateActiveTabs("faq");
        document.querySelectorAll(".faq-cat-pill").forEach(function (el) {
          el.classList.remove("is-active");
          el.removeAttribute("aria-current");
        });
        var allBtn = document.querySelector("#btn-show-all-faqs");
        if (allBtn) allBtn.classList.add("is-active");

        document.title = "Banco del Sol | Ayuda — Todas las preguntas frecuentes";
        contentEl.innerHTML = toolbar + gridsHtml;
        contentEl.classList.remove("is-loading");

        var searchInput = document.querySelector("#faq-unified-search");
        var countLabel = document.querySelector("#faq-unified-count");
        if (searchInput) {
          searchInput.addEventListener("input", function () {
            var q = searchInput.value.trim().toLowerCase();
            var visible = 0;
            contentEl.querySelectorAll('[data-unified-group="true"]').forEach(function (grid) {
              var groupVisible = 0;
              grid.querySelectorAll(".faq-help_accordion").forEach(function (acc) {
                var match = !q || acc.textContent.toLowerCase().indexOf(q) !== -1;
                acc.style.display = match ? "" : "none";
                if (match) {
                  visible++;
                  groupVisible++;
                }
              });
              grid.style.display = groupVisible > 0 ? "" : "none";
            });
            if (countLabel) {
              countLabel.textContent = "Mostrando " + visible + " de " + totalCount + " preguntas";
            }
          });
        }
      })
      .catch(function () {
        contentEl.classList.remove("is-loading");
      });
  }

  function initPjax() {
    cacheCurrentPage();

    document.addEventListener("click", function (e) {
      var allBtn = e.target.closest('[data-action="show-all"]');
      if (allBtn) {
        e.preventDefault();
        showAllFaqsUnified();
        return;
      }

      if (isFileProtocol) return; // Let native file:// links navigate cleanly

      var link = e.target.closest('a[data-pjax="true"]');
      if (!link) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

      var href = link.getAttribute("href");
      if (!href || href.startsWith("http") || href.startsWith("#")) return;

      e.preventDefault();
      var shouldScroll = Boolean(link.closest(".faq-pager") || link.closest("footer"));
      swapToPage(href, true, shouldScroll);
    });

    window.addEventListener("popstate", function () {
      if (isFileProtocol) return;
      swapToPage(window.location.href, false, false);
    });
  }

  function boot() {
    initAccordionDelegation();
    initMobileNav();
    initPjax();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
