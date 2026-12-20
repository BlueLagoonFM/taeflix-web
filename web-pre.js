/* TaeFlix web: runs BEFORE the shared UI script.
   - flags the page as the phone web app and tells the shared UI its own address (for phone invite/party links)
   - takes #invite= / #party= out of the address bar before the UI reads it as a route; web.js acts on them after boot */
"use strict";
window.TF_WEB = true;
window.TF_WEB_URL = location.origin + location.pathname;
window.TF_PARTY_URL = window.TF_PARTY_URL || "https://taeflix-party.taeflix-47a755.workers.dev";
(function(){
  const h = location.hash;
  const inv = h.match(/invite=([A-Za-z0-9_-]+)/) || location.search.match(/[?&]join=([A-Za-z0-9_-]+)/);
  const pty = h.match(/party=([A-Za-z0-9]+)/);
  if (!inv && !pty) return;
  if (inv) sessionStorage.setItem("tf_pendingInvite", inv[1]);
  if (pty) sessionStorage.setItem("tf_pendingParty", pty[1].toUpperCase());
  sessionStorage.setItem("tf_picked", "1");
  history.replaceState(null, "", location.pathname);   // not bookmarked or re-shared by accident
})();
