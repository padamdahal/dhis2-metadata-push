(function () {
  "use strict";

  // Keep all internal app links navigating cleanly inside the host index.html
  // view so DHIS2 Global Shell never leaves index.html or redirects full-page.
  document.addEventListener(
    "click",
    function (event) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      var target = event.target;
      if (!target || typeof target.closest !== "function") return;
      var link = target.closest("a[href]");
      if (!link) return;

      var rawHref = link.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      var resolved;
      try {
        resolved = new URL(rawHref, window.location.href);
      } catch (e) {
        return;
      }

      if (
        (resolved.protocol !== "http:" && resolved.protocol !== "https:") ||
        resolved.origin !== window.location.origin
      ) {
        return;
      }

      var fileName = resolved.pathname.split("/").pop() || "index.html";

      try {
        if (
          window.parent &&
          window.parent !== window &&
          typeof window.parent.__metadataPushOpen === "function"
        ) {
          if (window.parent.__metadataPushOpen(fileName)) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }
      } catch (e) {
        // Cross-origin parent; fall through to same-frame navigation
      }

      if (!resolved.searchParams.has("redirect")) {
        resolved.searchParams.set("redirect", "false");
      }

      event.preventDefault();
      event.stopPropagation();
      window.location.assign(resolved.href);
    },
    true
  );
})();
