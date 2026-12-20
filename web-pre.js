/* TaeFlix web: runs BEFORE the shared UI script.
   - flags the page as the phone web app
   - imports an invite link (?join=...) straight into localStorage so the UI boots into it */
"use strict";
window.TF_WEB = true;
(function(){
  // shared invite format with the Mac app: <url>#invite=<payload> (older ?join=<payload> links still work)
  const hm = location.hash.match(/^#invite=([A-Za-z0-9_-]+)/);
  const code = hm ? hm[1] : new URLSearchParams(location.search).get("join");
  if (!code) return;
  // strip the invite from the address bar so it isn't bookmarked or shared by accident
  history.replaceState(null, "", location.pathname + (hm ? "" : location.hash));
  let inv = null;
  try{ inv = JSON.parse(tfUnpack(code)); }catch(e){ inv = null; }
  if (!inv || inv.v !== 1 || !Array.isArray(inv.addons)){ sessionStorage.setItem("tf_inviteMsg", "That invite link is broken. Ask for a new one."); return; }
  const get = k => { try{ return JSON.parse(localStorage.getItem("tf_" + k)); }catch(e){ return null; } };
  const set = (k, v) => localStorage.setItem("tf_" + k, JSON.stringify(v));
  const profiles = get("profiles");
  const id = "p" + Date.now().toString(36);
  const prof = {id, name: String(inv.name || "Guest").slice(0, 30), color: "#14b8a6", pic: "gen:" + Math.floor(Math.random() * 100000)};
  if (profiles && profiles.some(p => p.admin)){
    // this device already belongs to an owner (e.g. Tae testing): just add the profile, keep everything else
    if (!confirm(`Add a profile for ${prof.name} on this device? Your own setup stays as it is.`)) return;
    profiles.push(prof); set("profiles", profiles); set("activeProfile", id);
  } else {
    // a friend's phone: they get one non-owner profile and the owner's addons; the Addons page stays locked
    const list = profiles && profiles.length ? profiles.filter(p => !p.admin) : [];
    if (!list.some(p => p.name === prof.name)) list.push(prof);
    set("profiles", list); set("activeProfile", (list.find(p => p.name === prof.name) || prof).id);
    set("managed", true);
    set("pendingAddons", inv.addons);
    set("addons", null);           // the UI reinstalls Cinemeta etc. itself, then web.js adds the owner's addons
    const tmdb = inv.tmdbKey || inv.tmdb, omdb = inv.omdbKey || inv.omdb;
    if (tmdb) set("tmdbKey", tmdb);
    if (omdb) set("omdbKey", omdb);
  }
  if (inv.limits && +inv.limits.maxQ){ const pid = JSON.parse(localStorage.getItem("tf_activeProfile")); localStorage.setItem(`tf_p_${pid}_maxQ`, JSON.stringify(+inv.limits.maxQ)); }
  sessionStorage.setItem("tf_picked", "1");
  sessionStorage.setItem("tf_inviteMsg", `Welcome, ${prof.name}! TaeFlix is ready.`);
})();
/* Invite payload, shared with the Mac app:
   base64url( UTF-8 bytes of JSON {v:1,name,addons:[manifest urls],tmdbKey?,omdbKey?,limits:{maxQ?}} XORed byte-wise with "taeflix" ), no padding.
   Light obfuscation so keys aren't readable at a glance in a chat message, not encryption. */
function tfPack(str){ const b = new TextEncoder().encode(str); let bin = ""; b.forEach((x, i) => bin += String.fromCharCode(x ^ "taeflix".charCodeAt(i % 7))); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function tfUnpack(code){ const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/")); return new TextDecoder().decode(Uint8Array.from(bin, (c, i) => c.charCodeAt(0) ^ "taeflix".charCodeAt(i % 7))); }
