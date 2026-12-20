/* TaeFlix web: runs AFTER the shared UI script (index.html) and adapts it for phones.
   Nothing streams through a server: video goes straight from TorBox to the phone's
   browser player, or to a player app the person picks. */
"use strict";
(function(){
const ua = navigator.userAgent;
const IOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const ANDROID = /Android/i.test(ua);
const TOUCH = matchMedia("(hover: none)").matches || navigator.maxTouchPoints > 0;
const STANDALONE = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
document.documentElement.classList.add("tfweb", IOS ? "ios" : ANDROID ? "android" : "desk");
if (TOUCH) document.documentElement.classList.add("touch");

/* ---------- player apps ---------- */
const enc = encodeURIComponent;
function androidIntent(url, pkg, title){
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":","")};action=android.intent.action.VIEW;type=video/*;` +
    (pkg ? `package=${pkg};` : "") + (title ? `S.title=${enc(title)};` : "") + "end";
}
const APPS = IOS ? [
  {id:"vlc", name:"VLC", note:"Free. Plays everything.", href:u => `vlc-x-callback://x-callback-url/stream?url=${enc(u)}`, store:"https://apps.apple.com/app/vlc-media-player/id650377962"},
  {id:"infuse", name:"Infuse", note:"Beautiful, Dolby/DTS audio.", href:u => `infuse://x-callback-url/play?url=${enc(u)}`, store:"https://apps.apple.com/app/infuse-video-player/id1136220934"},
  {id:"outplayer", name:"Outplayer", note:"Free with ads, fast seeking.", href:u => `outplayer://${u}`, store:"https://apps.apple.com/app/outplayer/id1449923287"},
  {id:"senplayer", name:"SenPlayer", note:"HDR and Dolby Vision.", href:u => `SenPlayer://x-callback-url/play?url=${enc(u)}`, store:"https://apps.apple.com/app/senplayer-hdr-media-player/id6443975850"},
  {id:"vidhub", name:"VidHub", note:"Free, clean design.", href:u => `open-vidhub://x-callback-url/open?url=${enc(u)}`, store:"https://apps.apple.com/app/vidhub-video-library-player/id1659622164"},
  {id:"nplayer", name:"nPlayer", note:"Paid, very capable.", href:u => `nplayer-${u}`, store:"https://apps.apple.com/app/nplayer/id1116905928"}
] : ANDROID ? [
  {id:"choose", name:"Choose an app…", note:"Android asks which player to use.", href:(u,t) => androidIntent(u, null, t)},
  {id:"vlc", name:"VLC", note:"Free. Plays everything.", href:(u,t) => androidIntent(u, "org.videolan.vlc", t)},
  {id:"mx", name:"MX Player", note:"Popular, hardware decoding.", href:(u,t) => androidIntent(u, "com.mxtech.videoplayer.ad", t)},
  {id:"mxpro", name:"MX Player Pro", note:"No ads.", href:(u,t) => androidIntent(u, "com.mxtech.videoplayer.pro", t)},
  {id:"just", name:"Just Player", note:"Free, open source.", href:(u,t) => androidIntent(u, "com.brouken.player", t)},
  {id:"mpv", name:"mpv", note:"Free, plays any format.", href:(u,t) => androidIntent(u, "is.xyz.mpv", t)}
] : [
  {id:"iina", name:"IINA", note:"Mac player.", href:u => `iina://weblink?url=${enc(u)}`},
  {id:"vlc", name:"VLC", note:"Desktop VLC.", href:u => `vlc://${u}`}
];
const appById = id => APPS.find(a => a.id === id);
function webPlayer(){ return LS.get("webPlayer", "ask"); }      // ask | browser | <app id>
function launchApp(app, o){
  const href = app.href(o.url, o.title);
  if (!library[o.meta.id]) library[o.meta.id] = {id:o.meta.id, type:o.type, name:o.meta.name, poster:o.meta.poster, added:Date.now()};
  // remember where they were so "Continue watching" still shows it
  const it = library[o.meta.id]; it.progress = Object.assign({}, it.progress && it.progress.videoId === o.videoId ? it.progress : {t:0, d:0}, {videoId:o.videoId, at:Date.now(), ext:app.id});
  saveLib();
  const t0 = Date.now();
  location.href = href;
  // if the app isn't installed nothing happens on iPhone: offer the App Store after a moment
  if (IOS && app.store) setTimeout(() => { if (document.visibilityState === "visible" && Date.now() - t0 < 3000) storeHint(app); }, 1800);
  else toast("Opening " + app.name + "…");
}
function storeHint(app){
  const t = el("div",{class:"toast tfstore"}, `Nothing opened? ${app.name} may not be installed. `, el("a",{href:app.store,target:"_blank",rel:"noopener",text:"Get it free"}));
  document.body.append(t); setTimeout(() => t.remove(), 6000);
}

/* can the phone's own browser play this? (best guess from the release name) */
function browserVerdict(info){
  if (!info) return {ok:true};
  if (IOS && info.mkv) return {ok:false, why:"This is an MKV file, which iPhone and iPad browsers can't play. Use a player app."};
  if (ANDROID && info.dolby) return {ok:false, why:"This file has Dolby/DTS sound, which is usually silent in Chrome. A player app is better."};
  if (!IOS && !ANDROID && info.dolby) return {ok:false, why:"Browsers can't play Dolby/DTS sound. A player app is better."};
  if (IOS && info.hevc) return {ok:true, why:"HEVC plays on newer iPhones only."};
  return {ok:true};
}

/* ---------- the "how do you want to watch?" sheet ---------- */
function pickPlayer(o){
  return new Promise(resolve => {
    const v = browserVerdict(o.info);
    let remember = false;
    const done = val => { ov.remove(); resolve(val); };
    const pick = val => { if (remember) { LS.set("webPlayer", val); toast("Saved. Change it in Settings › Player."); } done(val); };
    const row = (label, note, val, rec) => el("button",{class:"tfopt" + (rec ? " rec" : ""), onclick:() => pick(val)},
      el("b",{text:label}), rec ? el("span",{class:"chip",text:"Best for this file"}) : null, el("small",{text:note}));
    const sheet = el("div",{class:"tfsheet panel"},
      el("div",{class:"grab"}),
      el("h2",{style:{margin:"0 0 4px"},text:"Watch with…"}),
      el("div",{class:"muted",style:{fontSize:"13px",marginBottom:"10px"},text:o.title}),
      v.why ? el("div",{class:"tfwhy" + (v.ok ? "" : " bad"),text:v.why}) : null,
      row(IOS ? "This phone's player" : ANDROID ? "Chrome's player" : "Browser player", "Plays right here, with TaeFlix subtitles.", "browser", v.ok && !v.why),
      APPS.map((a, i) => row(a.name, a.note, a.id, !v.ok && i === 0)),
      el("div",{class:"tfsheet-foot"},
        el("label",{}, el("input",{type:"checkbox",onchange:e => remember = e.target.checked}), " Always use this"),
        el("button",{class:"btn ghost sm",text:"Copy link",onclick:() => { copyLink(o.url); }}),
        navigator.share ? el("button",{class:"btn ghost sm",text:"Share…",onclick:() => { navigator.share({title:o.title, url:o.url}).catch(()=>{}); done(null); }}) : null,
        el("button",{class:"btn ghost sm",text:"Cancel",onclick:() => done(null)})));
    const ov = el("div",{class:"modal tfmodal",onclick:e => { if (e.target === ov) done(null); }}, sheet);
    document.body.append(ov);
  });
}
async function copyLink(url){
  try{ await navigator.clipboard.writeText(url); toast("Link copied. Paste it into your player app."); }
  catch(e){ ask("Copy this link", {value:url}); }
}

/* ---------- overrides of the shared UI ---------- */
const _openPlayer = openPlayer;
window.prefPlayer = function(){ const w = webPlayer(); return w === "browser" ? "builtin" : w === "ask" ? "auto" : "external"; };
window.playStream = async function(o){
  let choice = webPlayer();
  if (choice !== "browser" && choice !== "ask" && !appById(choice)) choice = "ask";
  if (choice === "ask") choice = await pickPlayer(o);
  if (!choice) return;
  if (choice === "browser") return window.openPlayer(o);
  launchApp(appById(choice), o);
};
const _streamInfo = streamInfo;
window.streamInfo = function(s){
  const i = _streamInfo(s);
  i.inApp = browserVerdict(i).ok;
  return i;
};
window.openPlayer = function(o){
  const r = _openPlayer(o);            // builds the player synchronously in the browser
  try{ adaptPlayer(o); }catch(e){ console.warn(e); }
  return r;
};
function adaptPlayer(o){
  if (!player) return;
  const box = player.box, video = player.video;
  box.classList.add("tfplayer");
  // replace the Mac's IINA/VLC buttons with this phone's player apps
  const top = box.querySelector(".ptop");
  top.querySelectorAll('a[href^="iina://"],a[href^="vlc://"]').forEach(a => a.remove());
  const copyBtn = [...top.querySelectorAll("button")].find(b => b.textContent === "Copy link");
  if (copyBtn && !isAdmin()) copyBtn.remove();
  const appBtn = el("button",{class:"btn ghost sm",text:"Open in app",onclick:async () => {
    video.pause(); player.save(true);
    const pick = await pickPlayer(Object.assign({}, o, {info:o.info}));
    if (!pick) return;
    if (pick === "browser") return video.play();
    closePlayer(true); launchApp(appById(pick), o);
  }});
  top.append(appBtn);
  // AirPlay (iPhone/iPad/Safari) and Chromecast (Android Chrome)
  const ctl = box.querySelector(".pctl");
  const pipBtn = [...ctl.querySelectorAll(".pbtn")].find(b => /Picture in picture/.test(b.title));
  let castBtn = null;
  if (window.WebKitPlaybackTargetAvailabilityEvent){
    video.setAttribute("x-webkit-airplay", "allow");
    castBtn = iconBtn("cast", "AirPlay", () => video.webkitShowPlaybackTargetPicker());
    castBtn.style.display = "none";
    video.addEventListener("webkitplaybacktargetavailabilitychanged", e => { castBtn.style.display = e.availability === "available" ? "" : "none"; });
  } else if (video.remote && video.remote.prompt){
    castBtn = iconBtn("cast", "Cast to TV", () => video.remote.prompt().catch(err => { if (err.name !== "AbortError") toast("No cast devices found, or this stream can't be cast."); }));
    video.remote.watchAvailability(a => { castBtn.style.display = a ? "" : "none"; }).catch(() => {});
  }
  if (castBtn) ctl.insertBefore(castBtn, pipBtn || ctl.lastChild);
  // touch: first tap shows controls, second tap pauses; double-tap left/right edge seeks 10s
  if (TOUCH){
    let lastTap = 0, lastX = 0;
    box.addEventListener("click", e => {
      if (e.target !== video) return;
      const now = Date.now(), w = box.clientWidth, x = e.clientX;
      const edge = x < w * 0.33 ? -1 : x > w * 0.67 ? 1 : 0;
      if (edge && now - lastTap < 320 && Math.abs(x - lastX) < 80){
        e.stopPropagation(); player.seekBy(edge * 10); flash(edge > 0 ? "+10s" : "−10s"); lastTap = 0; return;
      }
      lastTap = now; lastX = x;
      if (box.classList.contains("idle")){
        e.stopPropagation(); box.dispatchEvent(new MouseEvent("mousemove"));
      }
    }, true);
    box.addEventListener("touchstart", () => box.dispatchEvent(new MouseEvent("mousemove")), {passive:true});
  }
  function flash(txt){ const f = el("div",{class:"tfflash",text:txt}); box.append(f); setTimeout(() => f.remove(), 600); }
  // web-friendly error text: point to player apps instead of IINA
  const err = box.querySelector(".err");
  new MutationObserver(() => {
    const p = err.querySelector("p");
    if (!p || p.dataset.tf) return;
    p.dataset.tf = "1";
    const apps = IOS ? "VLC or Infuse" : ANDROID ? "VLC or MX Player" : "VLC";
    p.textContent = p.textContent.replace(/([Oo])pen it in IINA or VLC/g, (m, o) => o + "pen it in a player app like " + apps).replace(/IINA or VLC/g, "a player app").replace(/IINA\/VLC/g, "a player app");
    if (!err.querySelector(".tfapp")) err.append(el("div",{style:{display:"flex",gap:"8px",marginTop:"10px",flexWrap:"wrap"}},
      el("button",{class:"btn sm tfapp",text:"Open in a player app",onclick:() => appBtn.click()}),
      el("button",{class:"btn ghost sm",text:"Dismiss",onclick:() => err.style.display = "none"})));
  }).observe(err, {childList:true, subtree:true});
  // landscape lock when going full screen on Android
  document.addEventListener("fullscreenchange", function fs(){
    if (!box.isConnected) return document.removeEventListener("fullscreenchange", fs);
    if (document.fullscreenElement && screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {});
  });
}
// iPhone has no element full screen: use the video's own full screen instead
if (!Element.prototype.requestFullscreen){
  Element.prototype.requestFullscreen = function(){
    if (this.webkitRequestFullscreen) { this.webkitRequestFullscreen(); return Promise.resolve(); }
    const v = this.tagName === "VIDEO" ? this : this.querySelector("video");
    if (v && v.webkitEnterFullscreen) v.webkitEnterFullscreen();
    return Promise.resolve();
  };
}
if (!document.exitFullscreen && document.webkitExitFullscreen) document.exitFullscreen = () => { document.webkitExitFullscreen(); return Promise.resolve(); };

/* ---------- settings: player, install, invites, reset ---------- */
const _renderSettings = renderSettings;
window.renderSettings = function(){
  _renderSettings();
  const panels = [...main.querySelectorAll(".panel")];
  const old = panels.find(p => { const h = p.querySelector("h2"); return h && h.textContent === "Player"; });
  const mine = playerPanel();
  if (old) old.replaceWith(mine); else main.append(mine);
  main.insertBefore(installPanel(), mine.nextSibling);
  if (isAdmin()) main.append(invitePanel());
  else if (LS.raw.get("managed", false)) main.append(managedPanel());
};
function playerPanel(){
  const cur = webPlayer();
  const sel = el("select",{}, [["ask","Ask me every time"],["browser", IOS ? "This phone's player" : ANDROID ? "Chrome's player" : "Browser player"], ...APPS.map(a => [a.id, a.name])]
    .map(([v,t]) => el("option",{value:v,text:t,selected:cur === v ? "selected" : null})));
  sel.addEventListener("change", () => { LS.set("webPlayer", sel.value); toast("Saved"); });
  return el("div",{class:"panel",style:{marginTop:"14px"}},
    el("h2",{style:{marginTop:0},text:"Player"}),
    el("p",{class:"muted",style:{marginTop:0}}, IOS
      ? "iPhone's own player is fine for MP4 files. Most releases are MKV, which only a player app can open. VLC is free; Infuse also plays Dolby and DTS sound."
      : ANDROID ? "Chrome plays most files. For Dolby/DTS sound or odd formats, a player app such as VLC, MX Player or Just Player is better."
      : "The browser plays MP4 and most MKV files, but not Dolby/DTS sound. Video always comes straight from TorBox, never through a server."),
    el("div",{class:"formrow"}, sel));
}
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; });
function installPanel(){
  if (STANDALONE) return el("span");
  const box = el("div",{class:"panel",style:{marginTop:"14px"}}, el("h2",{style:{marginTop:0},text:"Put TaeFlix on your home screen"}));
  if (IOS) box.append(el("ol",{class:"steps"},
    el("li",{}, "Open this page in ", el("b",{text:"Safari"}), "."),
    el("li",{}, "Tap the ", el("b",{text:"Share"}), " button (the square with an arrow)."),
    el("li",{}, "Choose ", el("b",{text:"Add to Home Screen"}), ", then ", el("b",{text:"Add"}), ".")));
  else if (installEvt) box.append(el("p",{class:"muted",style:{marginTop:0},text:"Installs like an app: full screen, its own icon, no browser bars."}),
    el("button",{class:"btn",text:"Install app",onclick:async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); }}));
  else box.append(el("p",{class:"muted",style:{marginTop:0},text:"In Chrome, open the ⋮ menu and choose Install app or Add to Home screen."}));
  return box;
}
function invitePanel(){
  const name = el("input",{placeholder:"Their name, e.g. Mum",style:{maxWidth:"260px"}});
  const out = el("div",{});
  return el("div",{class:"panel",style:{marginTop:"14px"}},
    el("h2",{style:{marginTop:0},text:"Invite family & friends"}),
    el("p",{class:"muted",style:{marginTop:0},text:"Makes a link that sets TaeFlix up on their phone with your addons and TorBox. They get their own profile, can't open the Addons page and never see your key on screen. Only send it to people you trust: anyone with the link can use your TorBox."}),
    el("div",{class:"formrow"}, name, el("button",{class:"btn",text:"Create invite link",onclick:() => {
      const n = name.value.trim(); if (!n) return toast("Type their name first");
      const streamAddons = addons.filter(a => a.manifest && (a.manifest.resources||[]).some(r => (typeof r === "string" ? r : r.name) === "stream") && !/opensubtitles/i.test(a.manifest.id));
      if (!streamAddons.length) return toast("Set up Torrentio or Comet in Addons first");
      const others = addons.filter(a => !streamAddons.includes(a) && ![CINEMETA, KITSU, OPENSUBS].includes(a.url));
      const payload = {v:1, name:n, addons:[...streamAddons, ...others].map(a => a.url), tmdbKey:LS.get("tmdbKey","") || undefined, omdbKey:LS.get("omdbKey","") || undefined};
      const link = location.origin + location.pathname + "#invite=" + tfPack(JSON.stringify(payload));
      out.replaceChildren(el("div",{class:"tfinvite"},
        el("div",{class:"muted",style:{fontSize:"13px"},text:`Invite for ${n} is ready. Send it in a private message.`}),
        el("div",{class:"formrow"},
          navigator.share ? el("button",{class:"btn",text:"Share…",onclick:() => navigator.share({title:"TaeFlix", text:`Here's your TaeFlix invite, ${n}. Open it on your phone:`, url:link}).catch(()=>{})}) : null,
          el("button",{class:"btn ghost",text:"Copy link",onclick:async () => { try{ await navigator.clipboard.writeText(link); toast("Invite copied"); }catch(e){ ask("Copy this invite", {value:link}); } }}))));
    }})), out);
}
function managedPanel(){
  return el("div",{class:"panel",style:{marginTop:"14px"}},
    el("h2",{style:{marginTop:0},text:"This phone"}),
    el("p",{class:"muted",style:{marginTop:0},text:"TaeFlix was set up here from an invite. To add someone else on this phone, open their invite link here too."}),
    el("button",{class:"btn danger sm",text:"Remove TaeFlix from this phone",onclick:() => {
      if (!confirm("Remove all TaeFlix profiles, watchlists and settings from this phone?")) return;
      Object.keys(localStorage).filter(k => k.startsWith("tf_")).forEach(k => localStorage.removeItem(k));
      location.href = location.pathname;
    }}));
}

/* ---------- addons from an invite (installed once the UI has booted) ---------- */
(function installPending(){
  const pend = LS.raw.get("pendingAddons", null);
  if (!pend || !pend.length) return;
  const wait = setInterval(async () => {
    if (!Array.isArray(addons) || !addons.some(a => a.url === CINEMETA)) return;
    clearInterval(wait);
    let ok = 0;
    for (const u of pend){ try{ await installAddon(u, true); ok++; }catch(e){} }
    if (ok) { localStorage.removeItem("tf_pendingAddons"); render(); }
    else toast("Couldn't reach the streaming addons. Check your connection and reopen TaeFlix.", 6000);
  }, 200);
  setTimeout(() => clearInterval(wait), 60000);
})();

/* ---------- small things ---------- */
const msg = sessionStorage.getItem("tf_inviteMsg");
if (msg){ sessionStorage.removeItem("tf_inviteMsg"); setTimeout(() => toast(msg, 4000), 600); }
// keep the browser's own address bar colour in step with the theme
const _applyTheme = applyTheme;
window.applyTheme = function(){ _applyTheme(); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || m.content; };
applyTheme();
// offline app shell
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
