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
  if (app.id !== "choose") LS.set("lastApp", app.id);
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
const HAS_MSE = !!(window.ManagedMediaSource || window.MediaSource);
// needs TaeFlix's on-phone converter (MKV -> MP4 in the browser, Dolby/DTS sound converted)
function needsConvert(info){
  if (!info || !HAS_MSE || LS.get("converter", false) !== true) return false;   // off by default: TorBox links block browser reads (Tae chose player apps for MKV)
  if (LS.raw.get("convBlocked", 0) > Date.now()) return false;   // host refused browser reads recently: go straight to player apps
  if (IOS) return !!info.mkv;
  return !!info.dolby;                 // Chrome plays plain MKV itself; Dolby/DTS sound needs converting
}
function browserVerdict(info){
  if (!info) return {ok:true};
  if (needsConvert(info)) return {ok:true, conv:true, why:(info.mkv ? "MKV file: TaeFlix converts it on your phone as it plays (new). " : "Dolby/DTS sound: TaeFlix converts it on your phone as it plays (new). ") + "If it won't start, pick a player app."};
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
      row(IOS ? "This phone's player" : ANDROID ? "Chrome's player" : "Browser player", "Plays right here, with TaeFlix subtitles.", "browser", v.ok && (!v.why || v.conv)),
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
  // a file the browser can't play goes straight to the player app used last time (no sheet)
  if (choice === "ask" && !browserVerdict(o.info).ok && appById(LS.get("lastApp", ""))) choice = LS.get("lastApp", "");
  else if (choice === "ask") choice = await pickPlayer(o);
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
  if (player && needsConvert(o.info || _streamInfo(o.stream || {url:o.url}))) startConverter(o, player);
  return r;
};
let mkvMod = null;
const loadMkv = () => mkvMod || (mkvMod = import("./mkv/tfmkv.js").catch(e => { mkvMod = null; throw e; }));
async function startConverter(o, pl){
  const video = pl.video, box = pl.box;
  pl.converting = true;
  video.pause(); video.removeAttribute("src"); video.load();
  const loading = box.querySelector(".ploading"), label = loading && loading.querySelector(".muted");
  const setLabel = t => { if (label && t) label.textContent = t; if (loading && t) loading.style.display = "flex"; };
  setLabel("Loading converter…");
  const lib = library[o.meta.id];
  const resumeAt = lib && lib.progress && lib.progress.videoId === o.videoId && lib.progress.t > 30 && (!lib.progress.d || lib.progress.t < lib.progress.d - 60) ? lib.progress.t : 0;
  try{
    const m = await loadMkv();
    if (!player || player !== pl) return;
    const c = await m.play(video, o.url, {startAt: resumeAt, preferLang: (LS.get("subLang","eng")||"eng").slice(0,2),
      onStatus: (t, err) => { if (err) showConvError(pl, o, err); else if (t) setLabel(t); }});
    if (!player || player !== pl) return c.destroy();
    pl.mkv = c;
    video.play().catch(() => {});
    if (c.audio.length > 1){
      const sel = el("select",{class:"psel",title:"Audio track"}, c.audio.map(a => el("option",{value:a.i,text:[a.lang && a.lang !== "und" ? a.lang.toUpperCase() : "Track " + (a.i+1), String(a.codec||"").toUpperCase(), a.channels > 2 ? a.channels + "ch" : ""].filter(Boolean).join(" · "),selected:a.on?"selected":null})));
      sel.addEventListener("change", () => { setLabel("Switching audio…"); c.setAudio(+sel.value).catch(e => showConvError(pl, o, e)); });
      const ctl = box.querySelector(".pctl"); if (ctl) ctl.insertBefore(sel, ctl.querySelector(".pbtn[title^='Subtitles']") || ctl.lastChild);
    }
  }catch(e){
    if (!player || player !== pl) return;
    showConvError(pl, o, e);
  }
}
function showConvError(pl, o, e){
  console.warn("converter:", e);
  pl.converting = false;
  if (pl.mkv) { pl.mkv.destroy(); pl.mkv = null; }
  // Chrome can still try the file itself (plain MKV plays there, maybe without Dolby sound)
  if (!IOS && !pl.triedNative){ pl.triedNative = true; pl.video.src = o.url; pl.video.play().catch(() => {}); toast("Couldn't convert this one, playing it directly", 4000); return; }
  const cors = e && e.name === "CorsError" || /doesn't let the browser|Failed to fetch|NetworkError|CORS/i.test(String(e && e.message));
  if (cors){
    // remember for a week so the next MKV goes straight to a player app, and hand this one over now
    LS.raw.set("convBlocked", Date.now() + 7 * 864e5);
    const pref = appById(webPlayer()) || appById(LS.get("lastApp", "")) || null;
    if (pref){ toast("This file needs a player app. Opening " + pref.name + "…", 3500); closePlayer(true); launchApp(pref, o); return; }
  }
  const err = pl.box.querySelector(".err"), loading = pl.box.querySelector(".ploading");
  if (loading) loading.style.display = "none";
  err.style.display = "block";
  pl.convMsg = () => [el("b",{text:"This file can't be converted on your phone."}),
    el("p",{text:(cors ? "The video host won't let the browser read this file directly. " : (e && e.message ? e.message + " " : "")) + "Open it in a player app like " + (IOS ? "VLC or Infuse" : "VLC or MX Player") + " instead."})];
  err.replaceChildren(...pl.convMsg());
  if (cors) setTimeout(() => { const b = err.querySelector(".tfapp"); if (b && player === pl) b.click(); }, 1200);
}
const _closePlayer = closePlayer;
window.closePlayer = function(noRender){
  if (player && player.mkv){ try{ player.mkv.destroy(true); }catch(e){} player.mkv = null; }
  return _closePlayer(noRender);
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
    if (player && player.box === box && p && /No sound\?|can't play this format/.test(p.textContent)){
      if (player.converting){ err.style.display = "none"; return; }
      if (player.convMsg){ err.replaceChildren(...player.convMsg()); return; }   // keep the converter's own explanation
    }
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
  if (!isAdmin() && LS.raw.get("managed", false)) main.append(managedPanel());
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
    el("div",{class:"formrow"}, sel),
    HAS_MSE ? el("label",{style:{display:"flex",gap:"10px",alignItems:"center",cursor:"pointer",marginTop:"6px"}},
      el("input",{type:"checkbox",checked:LS.get("converter", false) === true ? "" : null,style:{padding:0},onchange:e => { LS.set("converter", e.target.checked); toast("Saved"); }}),
      el("span",{}, el("b",{text:"Experimental: convert MKV and Dolby/DTS files on this phone. "}), el("span",{class:"muted",text:"Only works with video hosts that allow it (TorBox doesn't), so MKV files open in your player app instead."}))) : null);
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

/* ---------- invite / watch-party links (handled once the UI has booted) ---------- */
(function pendingLinks(){
  const inv = sessionStorage.getItem("tf_pendingInvite"), pty = sessionStorage.getItem("tf_pendingParty");
  if (!inv && !pty) return;
  const wait = setInterval(async () => {
    if (!Array.isArray(addons) || !addons.some(a => a.url === CINEMETA)) return;
    clearInterval(wait);
    sessionStorage.removeItem("tf_pendingInvite"); sessionStorage.removeItem("tf_pendingParty");
    if (inv){
      // a phone that's already really set up (e.g. Tae's own) gets asked first; a fresh one just accepts
      const setUp = profiles.some(p => p.admin) && (addons.some(a => /torbox|realdebrid|comet/i.test(a.url)) || Object.keys(library).length);
      if (!setUp || confirm("Add the invited profile on this phone? Your own setup stays as it is.")){
        await acceptInvite(inv);
        // no owner left on this phone: it's a friend's device, so the Addons page stays locked
        if (!profiles.some(p => p.admin)) LS.raw.set("managed", true);
      }
    }
    if (pty) setTimeout(() => partyJoin(pty), 400);
  }, 200);
  setTimeout(() => clearInterval(wait), 60000);
})();

/* ---------- "type from your phone": this phone sends text to an Xbox that showed a QR code ---------- */
(function pendingType(){
  const code = sessionStorage.getItem("tf_pendingType");
  if (!code) return;
  sessionStorage.removeItem("tf_pendingType");
  const api = (window.TF_ACCOUNT_URL || "https://taeflix-account.taeflix-47a755.workers.dev").replace(/\/+$/, "");
  const box = el("textarea",{rows:3,placeholder:"Type or paste here",autocomplete:"off",autocapitalize:"off",spellcheck:"false",style:{width:"100%",boxSizing:"border-box",fontSize:"16px"}});
  const msg = el("div",{class:"tfwhy",style:{display:"none"}});
  const send = el("button",{class:"btn",text:"Send to TV",onclick:async () => {
    if (!box.value.trim()) return box.focus();
    send.disabled = true; send.textContent = "Sending…";
    try{
      const r = await fetch(api + "/api/type/send", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({code, text:box.value})});
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Couldn't send it");
      msg.className = "tfwhy"; msg.textContent = "Sent ✓ It's on the TV now. You can close this.";
      box.value = "";
    }catch(e){ msg.className = "tfwhy bad"; msg.textContent = /fetch|network/i.test(e.message) ? "Can't reach the TaeFlix server. Check your internet." : e.message; }
    msg.style.display = ""; send.disabled = false; send.textContent = "Send to TV";
  }});
  const paste = navigator.clipboard && navigator.clipboard.readText ? el("button",{class:"btn ghost sm",text:"Paste",onclick:async () => { try{ box.value = await navigator.clipboard.readText(); }catch(e){} }}) : null;
  const ov = el("div",{class:"modal tfmodal",style:{zIndex:"10050"}}, el("div",{class:"tfsheet panel"},     // above the sign-in screen: no account needed for this
    el("div",{class:"grab"}),
    el("h2",{style:{margin:"0 0 4px"},text:"Type on your TV"}),
    el("div",{class:"muted",style:{fontSize:"13px",marginBottom:"8px"},text:"Whatever you send goes into the box that's selected on the TV (code " + code.toUpperCase() + ")."}),
    box, msg,
    el("div",{class:"tfsheet-foot"}, paste, el("button",{class:"btn ghost sm",text:"Close",onclick:() => ov.remove()}), send)));
  const show = () => { document.body.append(ov); setTimeout(() => box.focus(), 50); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show); else setTimeout(show, 300);
})();

/* ---------- small things ---------- */
// keep the browser's own address bar colour in step with the theme
const _applyTheme = applyTheme;
window.applyTheme = function(){ _applyTheme(); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || m.content; };
applyTheme();
// offline app shell
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
