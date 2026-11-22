"use strict";
/* ---------- Config ---------- */
const DEMO = true;
const WAIT_STEPS = [2, 5, 9, 14];          // days: 0-2 green, 3-5, 6-9, 10-14, 15+ red
const WAIT_COLORS = ["--w0","--w1","--w2","--w3","--w4"];
const WAIT_LABELS = ["0-2d","3-5d","6-9d","10-14d","15d+"];
const TECH_PALETTE = ["#4cc9f0","#f72585","#b5e48c","#ffb703","#9d4edd","#06d6a0","#ff7b54","#4895ef","#e9c46a","#f15bb5","#80ed99","#c77dff","#ff9e00","#00bbf9"];
const REFRESH_MS = 5 * 60 * 1000;
const STATE_NAMES = {ALABAMA:"AL",ALASKA:"AK",ARIZONA:"AZ",ARKANSAS:"AR",CALIFORNIA:"CA",COLORADO:"CO",CONNECTICUT:"CT",DELAWARE:"DE",FLORIDA:"FL",GEORGIA:"GA",HAWAII:"HI",IDAHO:"ID",ILLINOIS:"IL",INDIANA:"IN",IOWA:"IA",KANSAS:"KS",KENTUCKY:"KY",LOUISIANA:"LA",MAINE:"ME",MARYLAND:"MD",MASSACHUSETTS:"MA",MICHIGAN:"MI",MINNESOTA:"MN",MISSISSIPPI:"MS",MISSOURI:"MO",MONTANA:"MT",NEBRASKA:"NE",NEVADA:"NV","NEW HAMPSHIRE":"NH","NEW JERSEY":"NJ","NEW MEXICO":"NM","NEW YORK":"NY","NORTH CAROLINA":"NC","NORTH DAKOTA":"ND",OHIO:"OH",OKLAHOMA:"OK",OREGON:"OR",PENNSYLVANIA:"PA","RHODE ISLAND":"RI","SOUTH CAROLINA":"SC","SOUTH DAKOTA":"SD",TENNESSEE:"TN",TEXAS:"TX",UTAH:"UT",VERMONT:"VT",VIRGINIA:"VA",WASHINGTON:"WA","WEST VIRGINIA":"WV",WISCONSIN:"WI",WYOMING:"WY","DISTRICT OF COLUMBIA":"DC","PUERTO RICO":"PR"};
const CODES = new Set(Object.values(STATE_NAMES));

/* ---------- Pure helpers ---------- */
function parseDate(s){
  s = String(s || "").trim(); if (!s) return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) { const n = +s; if (n > 30000 && n < 80000) return new Date(Math.round((n - 25569) * 86400000) + new Date().getTimezoneOffset()*60000); }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) return new Date(+m[1], +m[2]-1, +m[3], +(m[4]||0), +(m[5]||0));
  m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})\s*([AP]M)?)?/i);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; let h = +(m[4]||0); if (m[6]) { const pm = /p/i.test(m[6]); if (h === 12) h = 0; if (pm) h += 12; }
    return new Date(y, +m[1]-1, +m[2], h, +(m[5]||0)); }
  const d = new Date(s); return isNaN(d) ? null : d;
}
function daysSince(d, now){ return d ? Math.max(0, Math.floor((now - d) / 86400000)) : null; }
function waitStep(days){ let i = 0; while (i < WAIT_STEPS.length && days > WAIT_STEPS[i]) i++; return i; }

function geocode(addr, geo){
  const a = String(addr || "").toUpperCase().replace(/\s+/g, " ").trim();
  if (!a) return null;
  let zip = null, m;
  const zips = [...a.matchAll(/\b(\d{5})(?:-\d{4})?\b/g)];
  if (zips.length) zip = zips[zips.length-1][1];
  else if ((m = a.match(/\b([A-Z]{2})\.?\s+(\d{4})\s*$/)) && CODES.has(m[1])) zip = "0" + m[2];   // leading zero lost in the sheet
  if (zip && geo.zip[zip]) return {ll: geo.zip[zip], prec: "zip"};
  const parts = a.split(",").map(x => x.trim()).filter(Boolean);
  let st = null, city = null;
  for (let i = parts.length - 1; i >= 0 && !st; i--) {
    const p = parts[i].replace(/\d[\d-]*$/, "").trim();
    if (CODES.has(p)) st = p; else if (STATE_NAMES[p]) st = STATE_NAMES[p];
    else { const w = p.split(" "); const last = w[w.length-1]; if (CODES.has(last) && w.length <= 3) { st = last; if (w.length > 1) city = w.slice(0,-1).join(" "); } }
    if (st && !city && i > 0) city = parts[i-1];
  }
  if (st && city && geo.city[city + "|" + st]) return {ll: geo.city[city + "|" + st], prec: "city"};
  if (st && geo.state[st]) return {ll: geo.state[st], prec: "state"};
  return null;
}

const NO_PARTS_RE = /no part|on ?site|inspect|diagnos|customer has|none\b/i;
function partsState(trackText, ship, opened){
  // returns {kind: 'arrived'|'noparts'|'waiting', since: Date|null, label, exact}
  if (ship) {
    const st = ship.status;
    if (st === "Delivered" || st === "Marked delivered") {
      const at = parseDate(ship.deliveredAt);
      return {kind: "arrived", since: at || opened, exact: !!at, label: at ? "Parts arrived" : "Parts marked arrived (date unknown, counting from ticket date)"};
    }
    if (st === "No parts") return {kind: "noparts", since: opened, exact: true, label: "No parts needed - counting from ticket date"};
    return {kind: "waiting", since: null, label: "Waiting on parts - " + (ship.partsEta || st || "no tracking yet"), eta: ship.eta};
  }
  const t = String(trackText || "");
  if (/deliver/i.test(t)) return {kind: "arrived", since: opened, exact: false, label: "Parts marked arrived (date unknown, counting from ticket date)"};
  if (NO_PARTS_RE.test(t)) return {kind: "noparts", since: opened, exact: true, label: "No parts needed - counting from ticket date"};
  return {kind: "waiting", since: null, label: "Waiting on parts" + (t ? " - " + t : "")};
}

function milesBetween(a, b){
  const R = 3958.8, toR = Math.PI / 180;
  const dLat = (b[0]-a[0])*toR, dLon = (b[1]-a[1])*toR;
  const h = Math.sin(dLat/2)**2 + Math.cos(a[0]*toR)*Math.cos(b[0]*toR)*Math.sin(dLon/2)**2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function buildTickets(feeds, geo, now){
  const A = feeds.vA || [], F = feeds.vF || [], I = feeds.vI || [], K = feeds.vK || [];
  const techName = new Map();
  (feeds.techs || []).slice(1).forEach(r => { if (r && r[0]) techName.set(String(r[0]).trim().toLowerCase(), [r[1], r[2] ? String(r[2]).trim().charAt(0) + "." : ""].filter(Boolean).join(" ")); });
  const ship = new Map();
  const sh = feeds.ship || []; const hd = (sh[0] || []).map(String);
  const col = n => hd.indexOf(n);
  const ci = {id: col("Ticket ID"), status: col("Status"), eta: col("ETA"), partsEta: col("Parts ETA"), deliveredAt: col("Delivered At")};
  sh.slice(1).forEach(r => { if (r && r[ci.id]) ship.set(String(r[ci.id]).trim(), {status: String(r[ci.status]||"").trim(), eta: r[ci.eta]||"", partsEta: r[ci.partsEta]||"", deliveredAt: r[ci.deliveredAt]||""}); });
  const out = [];
  for (let i = 1; i < K.length; i++) {
    const k = K[i] || []; if (String(k[0]||"").trim().toLowerCase() !== "open") continue;
    const a = A[i] || []; const id = String(a[0]||"").trim(); if (!id) continue;
    const vendor = String(a[1]||"").trim(); if (/^test$/i.test(vendor)) continue;
    const email = String(k[1]||"").trim();
    const opened = parseDate(a[2]);
    const parts = partsState(k[2], ship.get(id), opened);
    const g = geocode((I[i]||[])[0], geo);
    out.push({
      id, row: i + 1, vendor, caseNum: String(a[3]||"").trim(), opened,
      customer: String((F[i]||[])[0]||"").trim(), address: String((I[i]||[])[0]||"").trim(),
      techEmail: email.toLowerCase(), tech: email ? (techName.get(email.toLowerCase()) || email.split("@")[0]) : "",
      scheduled: String(k[3]||"").trim(),
      unassigned: !email || String(k[4]||"").trim().toUpperCase() !== "TRUE",
      parts, days: parts.since ? daysSince(parts.since, now) : null,
      ll: g ? g.ll : null, prec: g ? g.prec : null
    });
  }
  return out;
}

function suggestTechs(t, tickets, n){
  if (!t.ll) return [];
  const by = new Map();
  tickets.forEach(o => { if (o === t || o.unassigned || !o.techEmail || !o.ll) return;
    const e = by.get(o.techEmail) || {name: o.tech, email: o.techEmail, open: 0, near: Infinity};
    e.open++; e.near = Math.min(e.near, milesBetween(t.ll, o.ll)); by.set(o.techEmail, e); });
  return [...by.values()].sort((x, y) => x.near - y.near).slice(0, n || 3);
}

/* ---------- Page state ---------- */
const S = {mode: "parts", vendor: "All", techFilter: null, feeds: {}, fetchedAt: 0, tickets: [], geo: null, sel: null};
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const appLink = t => null;
let techColor = new Map();
function pinColor(t){
  if (S.mode === "tech") return t.unassigned ? "#ffffff" : (techColor.get(t.techEmail) || "#999");
  if (t.parts.kind === "waiting" || t.days == null) return css("--wait");
  return css(WAIT_COLORS[waitStep(t.days)]);
}
function fmtDate(d){ return d ? d.toLocaleDateString(undefined, {month: "short", day: "numeric"}) : ""; }
function partsLine(t){
  if (t.parts.kind === "waiting") return t.parts.label;
  if (t.parts.kind === "arrived" && t.parts.exact) return "Parts arrived " + fmtDate(t.parts.since) + " - " + t.days + (t.days === 1 ? " day" : " days") + " waiting";
  return t.parts.label + " - " + t.days + (t.days === 1 ? " day" : " days");
}

/* ---------- Map ---------- */
const svg = d3.select("#map"), gZoom = d3.select("#zoomg"), gPins = d3.select("#pins"), gTechs = d3.select("#techs");
let techData = [];
let projection = null, statesFeat = null, curT = d3.zoomIdentity, W = 0, H = 0;
const zoom = d3.zoom().scaleExtent([1, 40]).on("zoom", ev => { curT = ev.transform; gZoom.attr("transform", curT); placePins(); });
svg.call(zoom).on("dblclick.zoom", null);
d3.select("#zin").on("click", () => svg.transition().duration(250).call(zoom.scaleBy, 1.8));
d3.select("#zout").on("click", () => svg.transition().duration(250).call(zoom.scaleBy, 1/1.8));
d3.select("#zreset").on("click", () => svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity));

function layoutMap(){
  const r = document.getElementById("mapwrap").getBoundingClientRect();
  W = Math.max(300, r.width); H = Math.max(300, r.height);
  if (!statesFeat) return;
  projection = d3.geoAlbersUsa().fitExtent([[12, 12], [W - 12, H - 60]], statesFeat);
  const path = d3.geoPath(projection);
  d3.select("#states").selectAll("path").data(statesFeat.features).join("path").attr("class", "state").attr("d", path);
  renderPins();
}
new ResizeObserver(() => layoutMap()).observe(document.getElementById("mapwrap"));

let pinData = [];
function renderPins(){
  if (!projection) return;
  const vis = visibleTickets().filter(t => t.ll);
  const groups = new Map();
  pinData = [];
  vis.forEach(t => { const p = projection([t.ll[1], t.ll[0]]); if (!p) return;
    const key = Math.round(p[0]) + "," + Math.round(p[1]); const k = groups.get(key) || 0; groups.set(key, k + 1);
    const ang = k * 2.4, rad = k ? 5 + 2.2 * Math.sqrt(k) : 0;
    pinData.push({t, p, off: [Math.cos(ang) * rad, Math.sin(ang) * rad]}); });
  pinData.sort((a, b) => (a.t.unassigned - b.t.unassigned) || ((a.t.days ?? -1) - (b.t.days ?? -1)));
  const sel = gPins.selectAll("a.pin").data(pinData, d => d.t.id);
  sel.exit().remove();
  const enter = sel.enter().append("a").attr("class", "pin").attr("target", "_blank").attr("rel", "noopener");
  enter.append("circle").attr("class", "ring").attr("r", 9);
  enter.append("circle").attr("class", "dot").attr("r", 6);
  const all = enter.merge(sel);
  all.order()
    .attr("href", d => appLink(d.t))
    .attr("target", DEMO ? null : "_blank")
    .attr("role", d => appLink(d.t) ? null : "img")
    .attr("aria-label", d => (d.t.customer || "Ticket") + ", " + d.t.vendor + (d.t.tech ? ", " + d.t.tech : ""))
    .classed("waiting", d => S.mode === "parts" && d.t.parts.kind === "waiting")
    .classed("unassigned", d => d.t.unassigned)
    .classed("sel", d => S.sel === d.t.id)
    .classed("dimmed", d => S.mode === "tech" && S.techFilter && d.t.techEmail !== S.techFilter && !d.t.unassigned)
    .on("mousemove", (ev, d) => showTip(ev, d.t)).on("mouseleave", hideTip)
    .on("focus", (ev, d) => showTip(ev, d.t, true)).on("blur", hideTip)
    .on("click", (ev, d) => { if (DEMO || (matchMedia("(pointer:coarse)").matches && S.sel !== d.t.id)) { ev.preventDefault(); select(d.t.id); } });
  all.select("circle.dot").attr("fill", d => pinColor(d.t));
  renderTechs();
  placePins();
}
// Technician home bases: small gray diamonds, about the size of a ticket pin, drawn on top of the pins.
function renderTechs(){
  const list = (window.TICKETMAP_DEMO && window.TICKETMAP_DEMO.techs) ? window.TICKETMAP_DEMO.techs() : [];
  techData = list.map(x => ({ x, p: projection([x.ll[1], x.ll[0]]) })).filter(d => d.p);
  const sel = gTechs.selectAll("g.tech").data(techData, d => d.x.email);
  sel.exit().remove();
  const enter = sel.enter().append("g").attr("class", "tech").attr("role", "img").attr("tabindex", 0);
  enter.append("path").attr("d", "M0,-7L7,0L0,7L-7,0Z");
  enter.merge(sel)
    .attr("aria-label", d => "Technician " + d.x.name + ", based near " + d.x.base)
    .classed("dimmed", d => S.mode === "tech" && S.techFilter && d.x.email !== S.techFilter)
    .on("mousemove", (ev, d) => showTechTip(ev, d.x)).on("mouseleave", hideTip)
    .on("focus", (ev, d) => showTechTip(ev, d.x, true)).on("blur", hideTip);
}
function techTipHTML(x){
  const mine = S.tickets.filter(t => !t.unassigned && t.techEmail === x.email);
  const ready = mine.filter(t => t.parts.kind !== "waiting").length;
  return '<div class="nm">' + esc(x.name) + '</div><div><span class="k">Based near</span> ' + esc(x.base) + '</div>' +
    '<div><span class="k">Open tickets</span> ' + mine.length + ' <span class="k">(' + ready + ' ready to visit)</span></div>' +
    '<div class="hint">Made-up demo technician</div>';
}
function placePins(){
  gTechs.selectAll("g.tech").attr("transform", d => { const q = curT.apply(d.p); return "translate(" + q[0] + "," + q[1] + ")"; });
  gPins.selectAll("a.pin").attr("transform", d => { const q = curT.apply(d.p); return "translate(" + (q[0] + d.off[0]) + "," + (q[1] + d.off[1]) + ")"; });
}

/* ---------- Tooltip + selection ---------- */
const tip = document.getElementById("tip");
function tipHTML(t){
  const sug = t.unassigned ? suggestTechs(t, S.tickets, 3) : [];
  return '<div class="nm">' + esc(t.customer || "(no name)") + '</div>' +
    '<div>' + esc(t.address || "No address on ticket") + (t.prec && t.prec !== "zip" ? ' <span class="k">(placed by ' + t.prec + ')</span>' : '') + '</div>' +
    '<div><span class="k">Vendor</span> ' + esc(t.vendor) + (t.caseNum ? ' <span class="mono">#' + esc(t.caseNum) + '</span>' : '') + '</div>' +
    '<div><span class="k">Tech</span> ' + (t.unassigned ? '<b>Needs assigning</b>' + (t.tech ? ' <span class="k">(sheet shows ' + esc(t.tech) + ')</span>' : '') : esc(t.tech)) + '</div>' +
    '<div><span class="k">Parts</span> ' + esc(partsLine(t)) + '</div>' +
    (t.scheduled ? '<div><span class="k">Scheduled</span> ' + esc(t.scheduled) + '</div>' : '') +
    (t.opened ? '<div><span class="k">Opened</span> ' + esc(fmtDate(t.opened)) + '</div>' : '') +
    (sug.length ? '<div class="sugg" style="margin-top:6px">Closest techs: ' + sug.map(s => '<b>' + esc(s.name) + '</b> ' + Math.round(s.near) + ' mi, ' + s.open + ' open').join(" · ") + '</div>' : '') +
    '<div class="hint">' + 'Made-up demo ticket' + '</div>';
}
function showTip(ev, t, fromFocus){
  tip.innerHTML = tipHTML(t); tip.hidden = false;
  const r = document.getElementById("mapwrap").getBoundingClientRect();
  let x, y;
  if (fromFocus) { const pd = pinData.find(p => p.t === t); const q = pd ? curT.apply(pd.p) : [W/2, H/2]; x = q[0]; y = q[1]; }
  else { x = ev.clientX - r.left; y = ev.clientY - r.top; }
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.min(Math.max(8, x + 14), r.width - tw - 8) + "px";
  tip.style.top = Math.min(Math.max(8, y + 14), r.height - th - 8) + "px";
}
function showTechTip(ev, x, fromFocus){
  tip.innerHTML = techTipHTML(x); tip.hidden = false;
  const r = document.getElementById("mapwrap").getBoundingClientRect();
  let px, py;
  if (fromFocus) { const d = techData.find(e => e.x === x); const q = d ? curT.apply(d.p) : [W/2, H/2]; px = q[0]; py = q[1]; }
  else { px = ev.clientX - r.left; py = ev.clientY - r.top; }
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.min(Math.max(8, px + 14), r.width - tw - 8) + "px";
  tip.style.top = Math.min(Math.max(8, py + 14), r.height - th - 8) + "px";
}
function hideTip(){ tip.hidden = true; }
function select(id){
  S.sel = S.sel === id ? null : id;
  const t = S.tickets.find(x => x.id === S.sel);
  document.getElementById("selcard").innerHTML = t ? '<div class="card">' + tipHTML(t).replace(/<div class="hint">.*?<\/div>$/, '') + '' + '</div>' : "";
  if (t && t.ll && projection) { const p = projection([t.ll[1], t.ll[0]]); if (p) { const k = Math.max(curT.k, 4); svg.transition().duration(400).call(zoom.transform, d3.zoomIdentity.translate(W/2 - k*p[0], H/2 - k*p[1]).scale(k)); } }
  renderPins();
}

/* ---------- Side panel ---------- */
function visibleTickets(){ return S.tickets.filter(t => S.vendor === "All" || t.vendor === S.vendor); }
function rowHTML(t, sw, sub, val){
  return '<button class="row" data-id="' + esc(t.id) + '" aria-pressed="' + (S.sel === t.id) + '"><span class="sw" style="background:' + sw + '"></span><span class="t">' + esc(t.customer || "(no name)") + '<small>' + sub + '</small></span><span class="v">' + val + '</span></button>';
}
function renderSide(){
  const vis = visibleTickets();
  const un = vis.filter(t => t.unassigned).sort((a, b) => (a.opened || 0) - (b.opened || 0));
  const wait = vis.filter(t => t.parts.kind === "waiting").length;
  const hot = vis.filter(t => t.days != null && t.parts.kind !== "waiting" && waitStep(t.days) >= 3).length;
  document.getElementById("stats").innerHTML =
    '<div class="stat"><div class="n">' + vis.length + '</div><div class="l">Open tickets</div></div>' +
    '<div class="stat blink"><div class="n">' + un.length + '</div><div class="l">Need assigning</div></div>' +
    '<div class="stat"><div class="n">' + wait + '</div><div class="l">Waiting on parts</div></div>' +
    '<div class="stat hot"><div class="n">' + hot + '</div><div class="l">Ready 10+ days</div></div>';
  document.getElementById("unassigned").innerHTML = un.length ? un.map(t => {
    const s = suggestTechs(t, S.tickets, 2);
    return rowHTML(t, "#fff", esc(t.vendor + " · " + (t.address.split(",").slice(-2).join(",").trim() || "no address")) + (s.length ? '<span class="sugg" style="display:block">Closest: ' + s.map(x => '<b>' + esc(x.name) + '</b> ' + Math.round(x.near) + ' mi (' + x.open + ' open)').join(", ") + '</span>' : ''), esc(fmtDate(t.opened)));
  }).join("") : '<div class="empty">Every open ticket has a tech.</div>';
  const h2 = document.getElementById("list2h"), l2 = document.getElementById("list2");
  if (S.mode === "parts") {
    h2.textContent = "Longest waits since parts arrived";
    const ready = vis.filter(t => t.parts.kind !== "waiting" && t.days != null).sort((a, b) => b.days - a.days).slice(0, 10);
    l2.innerHTML = ready.length ? ready.map(t => rowHTML(t, css(WAIT_COLORS[waitStep(t.days)]), esc(t.vendor + " · " + (t.tech || "unassigned")), t.days + "d")).join("") : '<div class="empty">No ticket is waiting on a visit.</div>';
  } else {
    h2.textContent = "Techs by open tickets";
    const by = new Map();
    vis.forEach(t => { if (t.unassigned || !t.techEmail) return; const e = by.get(t.techEmail) || {email: t.techEmail, name: t.tech, n: 0, ready: 0}; e.n++; if (t.parts.kind !== "waiting") e.ready++; by.set(t.techEmail, e); });
    const rows = [...by.values()].sort((a, b) => b.n - a.n);
    l2.innerHTML = rows.map(e => '<button class="row" data-tech="' + esc(e.email) + '" aria-pressed="' + (S.techFilter === e.email) + '"><span class="sw" style="background:' + (techColor.get(e.email) || "#999") + '"></span><span class="t">' + esc(e.name) + '<small>' + e.ready + ' ready to visit</small></span><span class="v">' + e.n + ' open</span></button>').join("") || '<div class="empty">No assigned tickets.</div>';
  }
  const off = vis.filter(t => !t.ll || (projection && !projection([t.ll[1], t.ll[0]])));
  document.getElementById("offmap").innerHTML = off.length ? off.map(t => rowHTML(t, pinColor(t), esc(t.vendor + (t.caseNum ? " #" + t.caseNum : "") + " · " + (t.address ? "address not recognized" : "no address on ticket")), esc(t.tech || ""))).join("") : '<div class="empty">Every open ticket is on the map.</div>';
}
document.getElementById("side").addEventListener("click", ev => {
  const b = ev.target.closest("button.row"); if (!b) return;
  if (b.dataset.tech) { S.techFilter = S.techFilter === b.dataset.tech ? null : b.dataset.tech; renderAll(); return; }
  if (b.dataset.id) select(b.dataset.id);
});

function renderLegend(){
  const L = document.getElementById("legend");
  if (S.mode === "parts") {
    L.innerHTML = '<div class="scale">' + WAIT_COLORS.map((c, i) => '<span class="sw"><i style="background:var(' + c + ')"></i>' + WAIT_LABELS[i] + '</span>').join("") + '</div>' +
      '<div class="scale"><span class="sw"><i style="background:var(--wait)"></i>waiting on parts</span><span class="sw"><i class="ring"></i>needs assigning</span><span class="sw"><i class="dia"></i>technician</span></div>' +
      '<div style="color:var(--dim)">Days since parts arrived (or since the ticket opened when no parts are needed)</div>';
  } else {
    L.innerHTML = '<div class="scale"><span class="sw"><i style="background:#fff"></i>needs assigning</span><span class="sw"><i class="dia"></i>technician</span><span class="sw">Each color is one tech. Tap a tech in the list to isolate them.</span></div>';
  }
}
function renderVendors(){
  const counts = new Map(); S.tickets.forEach(t => counts.set(t.vendor, (counts.get(t.vendor) || 0) + 1));
  const names = ["All", ...[...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a))];
  if (S.vendor !== "All" && !counts.has(S.vendor)) S.vendor = "All";
  document.getElementById("vendors").innerHTML = names.map(v => '<button class="chip" data-v="' + esc(v) + '" aria-pressed="' + (S.vendor === v) + '">' + esc(v) + (v === "All" ? "" : " " + counts.get(v)) + '</button>').join("");
}
document.getElementById("vendors").addEventListener("click", ev => { const b = ev.target.closest("button.chip"); if (!b) return; S.vendor = b.dataset.v; renderAll(); });
function setMode(m){ S.mode = m; S.techFilter = null; document.getElementById("m-parts").setAttribute("aria-pressed", m === "parts"); document.getElementById("m-tech").setAttribute("aria-pressed", m === "tech"); try { localStorage.setItem("tm-mode", m); } catch (e) {} renderAll(); }
document.getElementById("m-parts").onclick = () => setMode("parts");
document.getElementById("m-tech").onclick = () => setMode("tech");

function renderAll(){
  const counts = new Map(); S.tickets.forEach(t => { if (!t.unassigned && t.techEmail) counts.set(t.techEmail, (counts.get(t.techEmail) || 0) + 1); });
  techColor = new Map([...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b)).map((e, i) => [e, TECH_PALETTE[i % TECH_PALETTE.length]]));
  renderVendors(); renderLegend(); renderSide(); renderPins();
}

/* ---------- Data ---------- */
function rebuild(){
  if (DEMO) { S.tickets = window.TICKETMAP_DEMO.tickets(new Date()); }
  else {
    const need = ["vA", "vF", "vI", "vK"];
    if (!S.geo || need.some(k => !S.feeds[k])) return;
    S.tickets = buildTickets(S.feeds, S.geo, new Date());
  }
  document.getElementById("loading").hidden = true;
  document.getElementById("fresh").innerHTML = DEMO ? '<b>Demo</b> · made-up tickets'
    : 'Updated <b>' + new Date(S.fetchedAt || Date.now()).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"}) + '</b> · refreshes every 5 min';
  renderAll();
}
function showError(){}
async function boot(){
  try { const r = await fetch("states.json"); const topo = await r.json(); statesFeat = topojson.feature(topo, topo.objects.states); layoutMap(); }
  catch (e) { document.getElementById("loading").textContent = "The map outline did not load. Reload the page."; }
  try { const m = localStorage.getItem("tm-mode"); if (m === "tech") setMode("tech"); } catch (e) {}
  renderLegend();
  if (DEMO) { rebuild(); return; }
}
// Recolor pins as days roll over even if the sheet has not changed.
setInterval(() => { if (DEMO || (S.geo && S.feeds.vK)) rebuild(); }, 10 * 60 * 1000);
boot();
