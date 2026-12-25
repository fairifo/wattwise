// Peta Kebocoran sebagai denah instalasi listrik.
// Ruangan = kategori perangkat user, titik beban = perangkat user, jalur = MCB -> kotak sambung -> titik beban.
import { rupiah } from "./utils.js";

const INK = "#111", WIRE = "#C0392B", OK = "#2E7D32", WARN = "#F5A300", BLUE = "#2B3FD6", PAPER = "#FBFBF8";
const X0 = 40, Y0 = 50, RW = 310, COR = 80, COL = [85, 225], PITCH = 80, HEAD = 64;
const state = { leaks: [], fixed: [] };

const data = () => window.__wattwise;
const standby = (p, t) => (p.watt * 0.05 * 24 / 1000) * 30 * t;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const toast = (m) => {
  const t = document.getElementById("toast"), tm = document.getElementById("toastMsg");
  if (!t || !tm) return;
  tm.innerText = m; t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2500);
};

// Susun ruangan: kategori terbesar dulu, taruh di sisi kiri/kanan lorong yang lebih pendek.
function layout(list) {
  const groups = {};
  list.forEach((p) => (groups[p.kategori || "Lainnya"] ??= []).push(p));
  const side = { L: [], R: [] }, h = { L: 0, R: 0 };
  Object.entries(groups).sort((a, b) => b[1].length - a[1].length).forEach(([nama, items]) => {
    const ht = HEAD + Math.ceil(items.length / 2) * PITCH;
    const s = h.L <= h.R ? "L" : "R";
    side[s].push({ nama, items, h: ht, side: s });
    h[s] += ht;
  });
  const total = Math.max(h.L, h.R, 240);
  for (const s of ["L", "R"]) {
    const arr = side[s];
    if (!arr.length) continue;
    arr[arr.length - 1].h += total - h[s]; // ruang terakhir memanjang sampai dinding bawah
    let y = Y0;
    arr.forEach((r) => { r.y = y; y += r.h; });
  }
  return { rooms: [...side.L, ...side.R], total };
}

export function drawDenah() {
  const box = document.getElementById("graphContainer");
  const { list, tarif } = data();
  if (!list.length) { box.innerHTML = `<p class="denah-note">Belum ada perangkat. Tambahkan perangkat di Dashboard untuk membuat denah.</p>`; return; }

  const { rooms, total } = layout(list);
  const cx = X0 + RW + COR / 2, X1 = X0 + 2 * RW + COR, yB = Y0 + total, yBld = yB + 90;
  const W = X1 + X0, H = yBld + 130;
  let walls = "", doors = "", wires = "", nodes = "";
  let minJy = Infinity;

  rooms.forEach((r) => {
    const rx = r.side === "L" ? X0 : X0 + RW + COR;
    const wx = r.side === "L" ? rx + RW : rx; // dinding sisi lorong
    const dir = r.side === "L" ? -1 : 1;      // arah masuk ke ruangan
    const jy = r.y + 34;
    minJy = Math.min(minJy, jy);

    walls += `<rect x="${rx}" y="${r.y}" width="${RW}" height="${r.h}" fill="none" stroke="${INK}" stroke-width="5"/>`;
    const tx = r.side === "L" ? rx + 14 : rx + RW - 14, anchor = r.side === "L" ? "start" : "end";
    walls += `<text x="${tx}" y="${r.y + 22}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="${INK}">${esc(r.nama.toUpperCase())}</text>`;

    // pintu ruangan (bukaan di dinding lorong + ayunan daun pintu)
    const dy = r.y + r.h - 54;
    doors += `<rect x="${wx - 4}" y="${dy}" width="8" height="40" fill="${PAPER}"/>`;
    doors += `<line x1="${wx}" y1="${dy + 40}" x2="${wx + dir * 40}" y2="${dy + 40}" stroke="${INK}" stroke-width="1.5"/>`;
    doors += `<path d="M${wx + dir * 40} ${dy + 40} A40 40 0 0 ${dir === 1 ? 0 : 1} ${wx} ${dy}" fill="none" stroke="${INK}" stroke-width="1"/>`;

    // kotak sambung di dinding
    nodes += `<rect x="${wx - 4}" y="${jy - 7}" width="8" height="6" fill="none" stroke="${BLUE}" stroke-width="1.5"/><rect x="${wx - 4}" y="${jy - 1}" width="8" height="6" fill="none" stroke="${BLUE}" stroke-width="1.5"/>`;

    // jalur bus: lorong -> kotak sambung -> kolom terjauh
    const maxCol = r.items.length > 1 ? 1 : 0;
    const busEnd = wx + dir * COL[maxCol];
    wires += `<line x1="${cx}" y1="${jy}" x2="${busEnd}" y2="${jy}" stroke="${WIRE}" stroke-width="1.6"/>`;

    const prev = [jy, jy];
    r.items.forEach((p, i) => {
      const c = i % 2, row = Math.floor(i / 2);
      const x = wx + dir * COL[c], y = jy + 38 + row * PITCH;
      const leak = state.leaks.includes(p.id), fixed = state.fixed.includes(p.id);
      const col = leak && fixed ? OK : WIRE;
      const dash = leak && fixed ? ` stroke-dasharray="6 4"` : "";
      wires += `<line x1="${x}" y1="${prev[c]}" x2="${x}" y2="${y}" stroke="${col}" stroke-width="1.6"${dash}/>`;
      prev[c] = y;
      const cost = standby(p, tarif);
      const tip = `${p.nama}: ${p.watt} W, ${p.jam} jam/hari` + (leak && !fixed ? ` | standby boros ± ${rupiah(cost)}/bln` : leak ? " | aliran sudah diputus" : "");
      const nm = p.nama.length > 16 ? p.nama.slice(0, 15) + "…" : p.nama;
      nodes += `<g><title>${esc(tip)}</title>`;
      if (leak && !fixed) nodes += `<circle class="leak-ring" cx="${x}" cy="${y}" r="12" fill="none" stroke="${WARN}" stroke-width="2.5"/>`;
      nodes += `<circle cx="${x}" cy="${y}" r="5" fill="${leak && fixed ? OK : "#E11"}"/>`;
      nodes += `<text x="${x}" y="${y + 24}" text-anchor="middle" font-size="11" font-weight="600" fill="${INK}">${esc(nm)}</text>`;
      nodes += `<text x="${x}" y="${y + 37}" text-anchor="middle" font-size="10" fill="#666">${p.watt} W</text></g>`;
    });
  });

  // dinding luar + pintu depan
  walls += `<rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${yBld - Y0}" fill="none" stroke="${INK}" stroke-width="7"/>`;
  doors += `<rect x="${cx - 28}" y="${yBld - 5}" width="56" height="10" fill="${PAPER}"/>`;
  doors += `<path d="M${cx - 28} ${yBld} V${yBld - 28} A28 28 0 0 1 ${cx} ${yBld}" fill="none" stroke="${INK}" stroke-width="1.2"/>`;
  doors += `<path d="M${cx + 28} ${yBld} V${yBld - 28} A28 28 0 0 0 ${cx} ${yBld}" fill="none" stroke="${INK}" stroke-width="1.2"/>`;

  // MCB + jalur utama (feeder) naik lewat lorong
  const my = yBld - 68;
  wires += `<line x1="${X0 + 84}" y1="${my + 22}" x2="${cx}" y2="${my + 22}" stroke="${WIRE}" stroke-width="2"/><line x1="${cx}" y1="${my + 22}" x2="${cx}" y2="${minJy}" stroke="${WIRE}" stroke-width="2"/>`;
  nodes += `<rect x="${X0 + 24}" y="${my}" width="60" height="44" fill="${BLUE}" stroke="${INK}" stroke-width="2"/><text x="${X0 + 54}" y="${my + 27}" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">MCB</text>`;
  nodes += `<circle cx="${cx}" cy="${minJy}" r="4" fill="${WIRE}"/>`;

  // garis ukuran (hiasan gambar teknik)
  let dim = `<g stroke="${INK}" stroke-width="1" fill="none"><line x1="${X0}" y1="${Y0 - 22}" x2="${X1}" y2="${Y0 - 22}"/>`;
  [X0, X0 + RW, X0 + RW + COR, X1].forEach((x) => (dim += `<line x1="${x}" y1="${Y0 - 30}" x2="${x}" y2="${Y0 - 14}"/>`));
  dim += `<line x1="${X0 - 24}" y1="${Y0}" x2="${X0 - 24}" y2="${yBld}"/><line x1="${X0 - 32}" y1="${Y0}" x2="${X0 - 16}" y2="${Y0}"/><line x1="${X0 - 32}" y1="${yBld}" x2="${X0 - 16}" y2="${yBld}"/></g>`;

  // legenda + blok judul
  const ly = yBld + 36;
  const legend = `
    <circle cx="${X0 + 6}" cy="${ly}" r="5" fill="#E11"/><text x="${X0 + 18}" y="${ly + 4}" font-size="11" fill="${INK}">Titik beban</text>
    <circle cx="${X0 + 130}" cy="${ly}" r="9" fill="none" stroke="${WARN}" stroke-width="2.5"/><text x="${X0 + 146}" y="${ly + 4}" font-size="11" fill="${INK}">Standby boros</text>
    <line x1="${X0 + 270}" y1="${ly}" x2="${X0 + 300}" y2="${ly}" stroke="${OK}" stroke-width="2" stroke-dasharray="6 4"/><text x="${X0 + 308}" y="${ly + 4}" font-size="11" fill="${INK}">Sudah diputus</text>
    <rect x="${X0 + 430}" y="${ly - 6}" width="8" height="6" fill="none" stroke="${BLUE}" stroke-width="1.5"/><rect x="${X0 + 430}" y="${ly}" width="8" height="6" fill="none" stroke="${BLUE}" stroke-width="1.5"/><text x="${X0 + 446}" y="${ly + 4}" font-size="11" fill="${INK}">Kotak sambung</text>`;
  const ty = H - 34;
  const title = `<circle cx="${cx - 150}" cy="${ty}" r="11" fill="none" stroke="${INK}" stroke-width="1.5"/><line x1="${cx - 166}" y1="${ty}" x2="${cx - 134}" y2="${ty}" stroke="${INK}"/><line x1="${cx - 150}" y1="${ty - 16}" x2="${cx - 150}" y2="${ty + 16}" stroke="${INK}"/>
    <text x="${cx - 128}" y="${ty + 5}" font-size="16" font-weight="800" fill="${INK}">DENAH INSTALASI LISTRIK</text><line x1="${cx - 166}" y1="${ty + 16}" x2="${cx + 150}" y2="${ty + 16}" stroke="${INK}" stroke-width="2"/>`;
  const frame = `<rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="none" stroke="${INK}" stroke-width="1.5"/><rect x="11" y="11" width="${W - 22}" height="${H - 22}" fill="none" stroke="${INK}" stroke-width="1"/>`;

  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="'Schibsted Grotesk',Arial,sans-serif" role="img" aria-label="Denah instalasi listrik rumah">${frame}${dim}${walls}${doors}${wires}${nodes}${legend}${title}</svg>`;
}

function summary() {
  const { list, tarif } = data();
  const open = state.leaks.filter((id) => !state.fixed.includes(id));
  const sum = open.reduce((s, id) => s + standby(list.find((p) => p.id === id), tarif), 0);
  const tl = document.getElementById("textTotalLeak"), tm = document.getElementById("textMST"), bt = document.getElementById("btnFixLeak");
  const top = open.map((id) => list.find((p) => p.id === id)).sort((a, b) => b.watt - a.watt).slice(0, 2);
  window._topLeaks = top.map((p) => ({ id: p.id, nama: p.nama }));
  if (!state.leaks.length) { tl.innerText = "Tidak ada perangkat berpotensi bocor."; tm.innerText = "Semua jalur aman."; bt.disabled = true; return; }
  tl.innerHTML = open.length
    ? `<strong>${open.length} perangkat</strong> masih memakai daya standby, sekitar <strong>${rupiah(sum)}/bulan</strong>.`
    : `Semua jalur bocor sudah diputus.`;
  tm.innerHTML = top.length
    ? `Putus jalur <strong>${top.map((p) => esc(p.nama)).join(" dan ")}</strong> lebih dulu, daya standbynya paling besar.`
    : `<span style="color:var(--success);font-weight:600">Aliran berhasil diputus.</span> Jalur berubah hijau putus-putus pada denah.`;
  bt.disabled = !top.length;
}

window.mulaiPemindaianPeta = () => {
  const box = document.getElementById("graphContainer");
  box.innerHTML = `<div class="denah-note"><div class="spinner"></div>Menelusuri jalur dari MCB ke tiap ruangan…</div>`;
  setTimeout(() => {
    state.fixed = [];
    state.leaks = data().list.filter((p) => p.prioritas <= 3).map((p) => p.id);
    drawDenah(); summary();
    toast(state.leaks.length ? `${state.leaks.length} jalur berpotensi bocor` : "Tidak ada kebocoran");
  }, 900);
};

window.terapkanPemutusanPeta = () => {
  (window._topLeaks || []).forEach((l) => state.fixed.includes(l.id) || state.fixed.push(l.id));
  drawDenah(); summary();
  toast("Aliran diputus");
};

// Saat tab dibuka, tampilkan denah (belum dipindai) alih-alih placeholder.
const origSwitch = window.switchTab;
window.switchTab = (tab) => {
  origSwitch(tab);
  if (tab === "graph") { state.leaks = []; state.fixed = []; drawDenah(); }
};