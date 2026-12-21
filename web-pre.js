/* TaeFlix web: runs BEFORE the shared UI script.
   - flags the page as the phone web app and tells the shared UI its own address (for phone invite/party links)
   - takes #invite= / #party= out of the address bar before the UI reads it as a route; web.js acts on them after boot */
"use strict";
window.TF_WEB = true;
window.TF_WEB_URL = location.origin + location.pathname;
window.TF_PARTY_URL = window.TF_PARTY_URL || "https://taeflix-party.taeflix-47a755.workers.dev";
/* Xbox: Edge on Xbox says "Xbox" in its user agent ("...Win64; x64; Xbox; Xbox Series X)" / "Xbox One").
   It gets TV mode: controller navigation, QR sign-in like the Fire TV, and only streams it can play.
   ?xbox=1 / ?xbox=0 forces it on or off (saved), for testing on a computer or if detection ever misses. */
(function(){
  const q = location.search.match(/[?&]xbox=([01])/);
  if (q) try{ localStorage.setItem("tf_xboxMode", q[1] === "1" ? "\"on\"" : "\"off\""); }catch(e){}
  let force = null; try{ force = JSON.parse(localStorage.getItem("tf_xboxMode") || "null"); }catch(e){}
  const isXbox = /\bXbox\b/i.test(navigator.userAgent);
  if (force === "off" || (!isXbox && force !== "on")) return;
  window.TF_XBOX = true;
  window.TF_TV = true;                       // the shared sign-in screen shows the "scan with your phone" QR code
  window.TF_TV_NAME = "Xbox";
  document.documentElement.classList.add("tv", "xbox");
  // Edge on Xbox: ask for D-pad/buttons as keys instead of the mouse pointer (ignored where unsupported)
  try{ navigator.gamepadInputEmulation = "keyboard"; }catch(e){}
  document.write('<script src="xbox.js?v=' + (document.currentScript && (document.currentScript.src.split("v=")[1] || "")) + '"><\/script>');
})();
(function(){
  const h = location.hash;
  const inv = h.match(/invite=([A-Za-z0-9_-]+)/) || location.search.match(/[?&]join=([A-Za-z0-9_-]+)/);
  const pty = h.match(/party=([A-Za-z0-9]+)/);
  const typ = h.match(/^#type=([A-Za-z0-9-]{4,12})/);   // "type from your phone" QR on an Xbox
  if (typ){ sessionStorage.setItem("tf_pendingType", typ[1]); history.replaceState(null, "", location.pathname); return; }
  if (!inv && !pty) return;
  if (inv) sessionStorage.setItem("tf_pendingInvite", inv[1]);
  if (pty) sessionStorage.setItem("tf_pendingParty", pty[1].toUpperCase());
  sessionStorage.setItem("tf_picked", "1");
  history.replaceState(null, "", location.pathname);   // not bookmarked or re-shared by accident
})();
