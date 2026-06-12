/* Flavor Companion — a lightweight explorer for ingredient pairings. */
"use strict";

const DATA = window.FLAVOR_DATA;
const ING = DATA.ingredients;
const LOOKUP = DATA.lookup;
const byId = Object.fromEntries(ING.map(e => [e.id, e]));

const LEVELS = {
  4: { title: "Holy Grail pairings", sub: "Iconic, time-honored combinations — the book’s highest praise", cls: "l4" },
  3: { title: "Highly recommended", sub: "Backed by an especially large number of chefs", cls: "l3" },
  2: { title: "Frequently recommended", sub: "Recommended by a number of chefs", cls: "l2" },
  1: { title: "Recommended", sub: "Suggested by one or more chefs", cls: "l1" },
};

/* ---------- helpers ---------- */
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function fold(s) {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function norm(s) {
  let n = fold(s)
    .replace(/[*“”"']/g, "")
    .replace(/\s*\(.*?\)/g, "")
    .split(/,? esp\.| e\.g\.| i\.e\./)[0]
    .replace(/[—-]/g, " ")
    .replace(/[^a-z0-9+:, ]/g, " ")
    .replace(/\s+/g, " ")
    .trim().replace(/^[ ,:]+|[ ,:]+$/g, "");
  return n;
}

function singular(s) {
  if (s.endsWith("ies")) return s.slice(0, -3) + "y";
  if (/(oes|shes|ches)$/.test(s)) return s.slice(0, -2);
  if (s.endsWith("s") && !s.endsWith("ss")) return s.slice(0, -1);
  return s;
}

function resolveName(text) {
  const n = norm(text);
  if (!n) return null;
  const cands = [n, n.split(" ").map(singular).join(" "), singular(n)];
  if (n.includes(",")) {
    const [head, rest] = [n.split(",")[0].trim(), n.split(",").slice(1).join(",").trim()];
    cands.push(rest + " " + head, head);
  }
  for (const c of cands) if (LOOKUP[c]) return LOOKUP[c];
  return null;
}

/* split "BEEF, esp. braised, or stewed" into main + qualifier */
function chipParts(text) {
  const m = text.match(/^(.*?)(,?\s+esp\..*|,?\s+e\.g\..*|\s*\(.*)$/s);
  if (m && m[1].trim()) return [m[1].trim().replace(/,$/, ""), m[2].trim()];
  const c = text.match(/^([^:]{2,40}):(.*)$/s);
  if (c) return [c[1].trim(), ":" + c[2]];
  return [text, ""];
}

function chipHTML(p, extraCls = "") {
  const lv = LEVELS[p.l] || LEVELS[1];
  const [main, qual] = chipParts(p.t);
  const sep = /^[,:]/.test(qual) ? "" : " ";
  const inner = esc(main) + (qual ? `${sep}<span class="q">${esc(qual)}</span>` : "");
  const cls = `chip ${lv.cls} ${extraCls}`.trim();
  if (p.id && byId[p.id]) return `<a class="${cls}" href="#/ing/${p.id}">${inner}</a>`;
  return `<span class="${cls}">${inner}</span>`;
}

/* ---------- reverse index (who recommends me) ---------- */
const backrefs = {};
for (const e of ING) {
  for (const p of e.pairings) {
    if (p.id && byId[p.id]) (backrefs[p.id] ??= []).push({ id: e.id, l: p.l });
  }
}
for (const k in backrefs) backrefs[k].sort((a, b) => b.l - a.l || byId[a.id].name.localeCompare(byId[b.id].name));

/* ---------- sidebar ---------- */
const $ = id => document.getElementById(id);
const mainEl = $("main");

function realTarget(e) { return e.alias_of && byId[e.alias_of] ? byId[e.alias_of] : e; }

function buildSidebar() {
  const sorted = [...ING].sort((a, b) => a.name.localeCompare(b.name));
  let html = "", letter = "";
  const letters = new Set();
  for (const e of sorted) {
    const L = e.name[0].toUpperCase();
    if (L !== letter) { letter = L; letters.add(L); html += `<h3 id="letter-${L}">${L}</h3>`; }
    const t = realTarget(e);
    const cls = e.alias_of ? "alias" : "";
    html += `<a href="#/ing/${t.id}" data-id="${t.id}" class="${cls}">${esc(e.name)}</a>`;
  }
  $("ingList").innerHTML = html;
  const count = ING.filter(e => !e.alias_of).length;
  $("ingCount").textContent = `${count} ingredients & cuisines`;
  $("letters").innerHTML = [...letters].map(L => `<button data-l="${L}">${L}</button>`).join("");
  $("letters").addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (b) document.getElementById("letter-" + b.dataset.l)?.scrollIntoView({ block: "start" });
  });
}

function markActive(id) {
  document.querySelectorAll(".inglist a.on").forEach(a => a.classList.remove("on"));
  if (id) {
    const a = document.querySelector(`.inglist a[data-id="${id}"]:not(.alias)`);
    if (a) { a.classList.add("on"); a.scrollIntoView({ block: "nearest" }); }
  }
  document.querySelectorAll(".topnav a").forEach(a => a.classList.remove("on"));
  const nav = location.hash.startsWith("#/match") ? "match" : (location.hash.startsWith("#/ing/") ? "" : "home");
  if (nav) document.querySelector(`.topnav a[data-nav="${nav}"]`)?.classList.add("on");
}

/* ---------- home view ---------- */
const FEATURED_POOL = [
  "basil", "chocolate-cocoa", "chicken", "tomatoes", "garlic", "lemons",
  "mushrooms", "salmon", "pork", "apples", "ginger", "rosemary",
  "strawberries", "shrimp", "lamb", "beets", "fennel", "vanilla",
  "figs-fresh", "duck", "honey", "mint", "scallops", "squash-butternut",
];

function homeView() {
  const nPair = ING.reduce((s, e) => s + e.pairings.length, 0);
  const nAff = ING.reduce((s, e) => s + e.affinities.length, 0);
  const picks = FEATURED_POOL.filter(id => byId[id]).sort(() => Math.random() - .5).slice(0, 8);
  mainEl.innerHTML = `
  <div class="hero">
    <h1>What flavor goes<br>with <em>what?</em></h1>
    <p class="lede">An interactive companion to your copy of <i>The Flavor Bible</i> —
      every ingredient, every pairing, every affinity, one click apart.</p>
    <div class="stats">
      <div class="stat"><b>${ING.filter(e => !e.alias_of).length}</b><span>Ingredients</span></div>
      <div class="stat"><b>${(nPair / 1000).toFixed(1)}k</b><span>Pairings</span></div>
      <div class="stat"><b>${nAff.toLocaleString()}</b><span>Affinities</span></div>
    </div>
    <div class="cta">
      <button class="btn" id="luckyBtn">🎲 Random ingredient</button>
      <a class="btn accent" href="#/match">Find pairings for my ingredients →</a>
    </div>
  </div>
  <div class="shelf">
    <h2>Start somewhere delicious</h2>
    <div class="cardgrid">
      ${picks.map(id => {
        const e = byId[id];
        const top = e.pairings.filter(p => p.l >= 3).slice(0, 2).map(p => chipParts(p.t)[0].toLowerCase());
        return `<a class="ingcard" href="#/ing/${id}"><b>${esc(e.name)}</b>
          <span>${esc(top.join(" · ")) || (e.meta.Season ? "in season: " + esc(e.meta.Season) : "")}</span></a>`;
      }).join("")}
    </div>
  </div>
  <div class="legend-box">
    <h2>How to read the pairings</h2>
    <p>The book polled dozens of leading chefs; typography encodes how often each pairing was praised.</p>
    <div class="legend-row"><span class="chip l4">pairing</span> Holy Grail — the most iconic combinations</div>
    <div class="legend-row"><span class="chip l3">pairing</span> Highly recommended by many chefs</div>
    <div class="legend-row"><span class="chip l2">pairing</span> Frequently recommended</div>
    <div class="legend-row"><span class="chip l1">pairing</span> Recommended</div>
    <div class="legend-row"><span class="chip avoid">pairing</span> Chefs advise avoiding this combination</div>
  </div>
  <p class="colophon">Built from a personally owned copy of <i>The Flavor Bible</i> by Karen Page &amp; Andrew Dornenburg
    (Little, Brown, 2008). For personal kitchen use — please support the authors and buy the book.</p>`;
  $("luckyBtn").onclick = () => {
    const real = ING.filter(e => !e.alias_of && e.pairings.length);
    location.hash = "#/ing/" + real[Math.floor(Math.random() * real.length)].id;
  };
}

/* ---------- ingredient view ---------- */
const META_ORDER = ["Season", "Taste", "Function", "Weight", "Volume", "Techniques", "Botanical relatives"];

function seeAlsoHTML(e) {
  if (!e.see?.length) return "";
  const links = e.see.map(ref =>
    ref.id && byId[ref.id]
      ? `<a href="#/ing/${ref.id}">${esc(byId[ref.id].name)}</a>`
      : esc(ref.t || ""));
  return `<p class="seealso">See also: ${links.filter(Boolean).join(" · ")}</p>`;
}

function ingredientView(id) {
  const e = byId[id];
  if (!e) { mainEl.innerHTML = `<div class="hero"><h1>Not found</h1><p class="lede">No ingredient at “${esc(id)}”.</p></div>`; return; }
  if (e.alias_of && byId[e.alias_of]) { location.replace("#/ing/" + e.alias_of); return; }

  const tips = e.meta.Tips || e.meta["Techniques/Tips"] || "";
  const chipsMeta = META_ORDER.filter(k => e.meta[k] && !(k === "Techniques" && e.meta["Techniques/Tips"]))
    .map(k => `<span class="metachip"><b>${k === "Botanical relatives" ? "Relatives" : k}</b> ${esc(e.meta[k])}</span>`)
    .join("");

  const groups = [4, 3, 2, 1].map(l => {
    const items = e.pairings.filter(p => p.l === l);
    if (!items.length) return "";
    const lv = LEVELS[l];
    return `<section class="level">
      <div class="level-head"><h2>${l === 4 ? "★ " : ""}${lv.title}</h2><span class="sub">${lv.sub} · ${items.length}</span></div>
      <div class="chips">${items.map(p => chipHTML(p)).join("")}</div>
    </section>`;
  }).join("");

  const avoid = e.avoid.length ? `<section class="level avoid-head">
      <div class="level-head"><h2>Avoid</h2><span class="sub">combinations the chefs warn against</span></div>
      <div class="chips">${e.avoid.map(p => chipHTML(p, "avoid")).join("")}</div>
    </section>` : "";

  const selfN = norm(e.name).split(",")[0];
  const affin = e.affinities.length ? `<section class="affin">
      <div class="level-head"><h2>Flavor affinities</h2><span class="sub">combinations that sing together · ${e.affinities.length}</span></div>
      ${e.affinities.map(combo => `<div class="affin-row">${combo.map(part => {
        const pid = resolveName(part);
        const isSelf = norm(part).startsWith(selfN);
        if (isSelf) return `<span class="self">${esc(part)}</span>`;
        return pid ? `<a href="#/ing/${pid}">${esc(part)}</a>` : `<span>${esc(part)}</span>`;
      }).join('<span class="plus">+</span>')}</div>`).join("")}
    </section>` : "";

  const back = backrefs[e.id] || [];
  const backHTML = back.length ? `<section class="backlinks">
      <div class="level-head"><h2>Also praised alongside</h2><span class="sub">${back.length} ingredients recommend ${esc(e.name)} in their own entries</span></div>
      <div class="chips">${back.slice(0, 48).map(b => chipHTML({ t: byId[b.id].name, l: b.l, id: b.id })).join("")}
      ${back.length > 48 ? `<button class="chip" id="moreBack">+ ${back.length - 48} more</button>` : ""}</div>
    </section>` : "";

  mainEl.innerHTML = `
    <p class="crumb"><a href="#/">Explore</a> / ${esc(e.name[0])}</p>
    <div class="ing-head">
      <h1>${esc(e.name)}</h1>
      ${e.desc ? `<p class="desc">${esc(e.desc)}</p>` : ""}
      ${seeAlsoHTML(e)}
    </div>
    <div class="metachips">${chipsMeta}</div>
    ${tips ? `<div class="tipbox"><b>Chef’s tip</b> &nbsp;${esc(tips)}</div>` : ""}
    ${e.note ? `<p class="note">${esc(e.note)}</p>` : ""}
    <div class="pair-actions">
      <a class="btn ghost" href="#/match/${e.id}">⚭ Find shared pairings with…</a>
    </div>
    ${groups}${avoid}${affin}${backHTML}
    <p class="colophon">Typography mirrors the book: ★ gold = “Holy Grail”, red caps = highly recommended,
      bold = frequently recommended. Dashed chips have no entry of their own.</p>`;

  $("moreBack")?.addEventListener("click", () => {
    $("moreBack").outerHTML = back.slice(48).map(b => chipHTML({ t: byId[b.id].name, l: b.l, id: b.id })).join("");
  });
  window.scrollTo(0, 0);
}

/* ---------- match view ---------- */
let matchSel = [];

function pairKey(p) { return p.id && byId[p.id] ? "#" + p.id : norm(p.t); }
function pairLabel(p) { return p.id && byId[p.id] ? byId[p.id].name : chipParts(p.t)[0]; }

function matchView(idsCsv) {
  matchSel = (idsCsv || "").split(",").filter(id => byId[id]);
  mainEl.innerHTML = `
    <div class="match-head">
      <h1>Pairing Finder</h1>
      <p>Pick two or more ingredients you have on hand — see every flavor the chefs
         recommend with <b>all</b> of them, ranked by enthusiasm.</p>
      <div class="match-picker">
        <input id="matchInput" placeholder="Add an ingredient… (e.g. pork, apples)" autocomplete="off">
        <div class="search-results" id="matchResults" hidden></div>
      </div>
      <div class="match-sel" id="matchSel"></div>
    </div>
    <div class="match-results" id="matchOut"></div>`;
  renderSel();
  wireTypeahead($("matchInput"), $("matchResults"), pick => {
    if (!matchSel.includes(pick.id)) matchSel.push(pick.id);
    $("matchInput").value = "";
    syncMatchHash();
  });
  renderMatch();
  window.scrollTo(0, 0);
}

function syncMatchHash() {
  const h = "#/match" + (matchSel.length ? "/" + matchSel.join(",") : "");
  if (location.hash !== h) { history.replaceState(null, "", h); }
  renderSel(); renderMatch();
}

function renderSel() {
  $("matchSel").innerHTML = matchSel.map(id =>
    `<span class="selchip">${esc(byId[id].name)}<button data-x="${id}" aria-label="remove">✕</button></span>`).join("");
  $("matchSel").querySelectorAll("button").forEach(b => b.onclick = () => {
    matchSel = matchSel.filter(x => x !== b.dataset.x); syncMatchHash();
  });
}

function renderMatch() {
  const out = $("matchOut");
  if (matchSel.length < 2) {
    out.innerHTML = `<div class="match-empty">${matchSel.length === 1
      ? `Add one more ingredient to see what pairs with both.`
      : `Add at least two ingredients to begin.`}</div>`;
    return;
  }
  // key -> {label, id?, who: {selId: level}}
  const tally = {};
  for (const selId of matchSel) {
    const e = byId[selId];
    for (const p of e.pairings) {
      const k = pairKey(p);
      if (!k || k === "#" + selId) continue;
      const t = (tally[k] ??= { label: pairLabel(p), id: p.id, who: {} });
      t.who[selId] = Math.max(t.who[selId] || 0, p.l);
    }
    // selected ingredients recommending each other count as a hit for both
    for (const other of matchSel) {
      if (other === selId) continue;
      const hit = e.pairings.find(p => p.id === other);
      if (hit) {
        const t = (tally["#" + other] ??= { label: byId[other].name, id: other, who: {} });
        t.who[selId] = Math.max(t.who[selId] || 0, hit.l);
      }
    }
  }
  const rows = Object.values(tally)
    .map(t => ({ ...t, n: Object.keys(t.who).length, score: Object.values(t.who).reduce((a, b) => a + b, 0) }))
    .filter(t => t.n >= 2);
  rows.sort((a, b) => b.n - a.n || b.score - a.score || a.label.localeCompare(b.label));

  if (!rows.length) {
    out.innerHTML = `<div class="match-empty">No flavor is recommended with at least two of those —
      try removing one, or explore each ingredient’s own page.</div>`;
    return;
  }
  const full = rows.filter(r => r.n === matchSel.length);
  const partial = rows.filter(r => r.n < matchSel.length);
  const row = r => {
    const maxL = Math.max(...Object.values(r.who));
    const chip = chipHTML({ t: r.label, l: maxL, id: r.id });
    const who = matchSel.filter(s => r.who[s]).map(s =>
      `<span class="l${r.who[s]}">${esc(byId[s].name.split(",")[0].split(" —")[0])}</span>`).join("");
    return `<div class="mrow">${chip}<div class="who">${who}</div></div>`;
  };
  out.innerHTML = `
    ${full.length ? `<div class="group"><h2>Pairs with all ${matchSel.length} ✦</h2>
      <p class="sub">${full.length} shared ${full.length === 1 ? "flavor" : "flavors"} — badges show each ingredient’s enthusiasm</p>
      ${full.map(row).join("")}</div>` : ""}
    ${matchSel.length > 2 && partial.length ? `<div class="group"><h2>Pairs with some</h2>
      <p class="sub">recommended by at least two of your ingredients</p>
      ${partial.slice(0, 80).map(row).join("")}</div>` : ""}`;
}

/* ---------- search / typeahead ---------- */
const searchIndex = ING.map(e => {
  let inv = "";
  if (e.name.includes(",")) {  // "Cheese, Goat — Fresh" ⇄ "goat cheese"
    const [head, rest] = [e.name.split(",")[0], e.name.split(",").slice(1).join(" ")];
    inv = fold((rest + " " + head).replace(/—/g, " ").replace(/\s+/g, " ").trim());
  }
  return { e, name: fold(e.name), inv, desc: e.desc ? fold(e.desc) : "" };
});

function searchIngredients(q) {
  const n = fold(q.trim());
  if (n.length < 2) return [];
  const scored = [];
  for (const x of searchIndex) {
    let s = -1;
    if (x.name.startsWith(n)) s = 0;
    else if (x.name.split(/[\s,—/]+/).some(w => w.startsWith(n))) s = 1;
    else if (x.inv && x.inv.startsWith(n)) s = 1;
    else if (x.name.includes(n) || x.inv.includes(n)) s = 2;
    else if (x.desc.includes(n)) s = 3;
    if (s >= 0) scored.push({ e: x.e, s });
  }
  scored.sort((a, b) => a.s - b.s || a.e.name.length - b.e.name.length);
  return scored.slice(0, 12).map(x => x.e);
}

function wireTypeahead(input, box, onPick) {
  let items = [], active = -1;
  const render = () => {
    if (!items.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = items.map((e, i) => {
      const t = realTarget(e);
      const hint = e.alias_of ? `→ ${esc(t.name)}` : (e.meta.Season ? esc(e.meta.Season) : "");
      return `<a href="#/ing/${t.id}" data-i="${i}" class="${i === active ? "active" : ""}">${esc(e.name)} <span class="hint">${hint}</span></a>`;
    }).join("");
    box.querySelectorAll("a").forEach(a => a.onclick = ev => { ev.preventDefault(); choose(+a.dataset.i); });
  };
  const choose = i => {
    if (!items[i]) return;
    const t = realTarget(items[i]);
    items = []; active = -1; render();
    onPick(t);
  };
  input.addEventListener("input", () => { items = searchIngredients(input.value); active = items.length ? 0 : -1; render(); });
  input.addEventListener("keydown", ev => {
    if (ev.key === "ArrowDown") { active = Math.min(active + 1, items.length - 1); render(); ev.preventDefault(); }
    else if (ev.key === "ArrowUp") { active = Math.max(active - 1, 0); render(); ev.preventDefault(); }
    else if (ev.key === "Enter") { choose(active); ev.preventDefault(); }
    else if (ev.key === "Escape") { items = []; render(); input.blur(); }
  });
  input.addEventListener("blur", () => setTimeout(() => { items = []; render(); }, 150));
}

/* ---------- router ---------- */
function route() {
  const h = location.hash || "#/";
  document.body.classList.remove("nav-open");
  if (h.startsWith("#/ing/")) {
    const id = decodeURIComponent(h.slice(6));
    ingredientView(id);
    markActive(byId[id]?.alias_of || id);
  } else if (h.startsWith("#/match")) {
    matchView(h.split("/")[2] || "");
    markActive(null);
  } else {
    homeView();
    markActive(null);
  }
}

/* ---------- boot ---------- */
buildSidebar();
wireTypeahead($("search"), $("searchResults"), pick => {
  $("search").value = "";
  location.hash = "#/ing/" + pick.id;
});
$("menuBtn").onclick = () => document.body.classList.toggle("nav-open");
$("scrim").onclick = () => document.body.classList.remove("nav-open");
window.addEventListener("hashchange", route);
route();
