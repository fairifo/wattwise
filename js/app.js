import { Perangkat } from "./models.js";
import { greedyKnapsack, dpKnapsack } from "./algorithms.js";
import { rupiah } from "./utils.js";

const API_BASE = "https://wattwise-production-01c1e329.up.railway.app/api";

// =========================================================
// FORMAT & PARSE ANGKA RUPIAH
// =========================================================
function formatRibuan(angka) {
  const n = String(angka).replace(/\D/g, "");
  if (!n) return "";
  return Number(n).toLocaleString("id-ID");
}
function parseRibuan(str) {
  return Number(String(str).replace(/\D/g, "")) || 0;
}

// STATE — tanpa daftar default
let perangkatList = [];
let idCounter = 1;
let lastResult = null;
let tarifAktif = 1444.7;
let kenaikanPersen = 0;

let userProfile = {
  nama: "Pengguna",
  targetHemat: 0,
  rumah: "Rumah Utama",
  email: ""
};

function getUserKey(suffix) {
  const email = (userProfile.email || "guest").toLowerCase();
  return `wattwise-${suffix}_${email}`;
}

window.__wattwise = {
  get list() { return perangkatList; },
  get tarif() { return tarifAktif; }
};

window.openModal = () => document.getElementById("modalTambah").style.display = "flex";
window.closeModal = () => document.getElementById("modalTambah").style.display = "none";
window.closeSimulasi = () => document.getElementById("modalSimulasi").style.display = "none";

window.toggleTechnicalDetails = () => {
  const el = document.getElementById("technicalDetails");
  if (el) el.style.display = el.style.display === "none" ? "block" : "none";
};

window.hapusPerangkat = (id) => {
  perangkatList = perangkatList.filter(p => p.id !== id);
  renderTabel();
  updateMetrics();
  const card = document.getElementById("cardHasil");
  if (card) card.style.display = "none";
  lastResult = null;
  showToast("Perangkat dihapus");
};

window.openThemeModal = () => document.getElementById("modalTema").style.display = "flex";
window.closeThemeModal = () => document.getElementById("modalTema").style.display = "none";

window.setAccentColor = (primary, hover) => {
  const hexToRgb = (hex) => {
    let c = hex.substring(1).split('');
    if (c.length === 3) c = [c[0], c[0], c[1], c[1], c[2], c[2]];
    c = '0x' + c.join('');
    return [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(',');
  };
  const rgb = hexToRgb(primary);
  const root = document.documentElement;
  root.style.setProperty('--primary', primary);
  root.style.setProperty('--primary-hover', hover);
  root.style.setProperty('--primary-glow', `rgba(${rgb}, 0.3)`);
  root.style.setProperty('--primary-rgb', rgb);
  localStorage.setItem('wattwise-accent', JSON.stringify({ primary, hover }));
  closeThemeModal();
  showToast("Warna tema berhasil diubah!");
};

function loadAccentColor() {
  const saved = localStorage.getItem('wattwise-accent');
  if (saved) {
    const { primary, hover } = JSON.parse(saved);
    const hexToRgb = (hex) => {
      let c = hex.substring(1).split('');
      if (c.length === 3) c = [c[0], c[0], c[1], c[1], c[2], c[2]];
      c = '0x' + c.join('');
      return [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(',');
    };
    const rgb = hexToRgb(primary);
    const root = document.documentElement;
    root.style.setProperty('--primary', primary);
    root.style.setProperty('--primary-hover', hover);
    root.style.setProperty('--primary-glow', `rgba(${rgb}, 0.3)`);
    root.style.setProperty('--primary-rgb', rgb);
  }
}

window.openProfileModal = () => {
  document.getElementById("inProfilNama").value = userProfile.nama;
  document.getElementById("inProfilTarget").value = formatRibuan(userProfile.targetHemat || "");
  document.getElementById("inProfilRumah").value = userProfile.rumah || "";
  document.getElementById("modalProfil").style.display = "flex";
};
window.closeProfileModal = () => { document.getElementById("modalProfil").style.display = "none"; };

function showToast(msg) {
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toastMsg");
  if (!toast || !toastMsg) return;
  toastMsg.innerText = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3000);
}
function setDate() {
  const el = document.getElementById("currentDate");
  if (!el) return;
  el.innerText = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}
function animateValue(el, start, end, duration = 800, prefix = "Rp ") {
  if (!el) return;
  const range = end - start;
  const startTime = performance.now();
  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const current = start + range * (1 - Math.pow(1 - progress, 3));
    el.innerText = prefix + Math.round(current).toLocaleString("id-ID");
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
  popMetric(el);
}

async function apiFetch(path, options = {}) {
  const token = localStorage.getItem("wattwise-token");
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API_BASE + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function simpanPerangkatUser() {
  if (!userProfile.email) return;
  const data = perangkatList.map(p => ({
    id: p.id, nama: p.nama, watt: p.watt, jam: p.jam,
    prioritas: p.prioritas, kategori: p.kategori
  }));
  localStorage.setItem(getUserKey("perangkat"), JSON.stringify(data));
}

function renderTabel() {
  const tbody = document.getElementById("tabelPerangkatBody");
  if (!tbody) return;

  if (perangkatList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:2rem; color:var(--text-muted);">Belum ada perangkat. Klik <strong>Tambah</strong> untuk menambahkan perangkat pertama Anda.</td></tr>`;
  } else {
    tbody.innerHTML = perangkatList.map(p => `
      <tr>
        <td><strong>${p.nama}</strong></td>
        <td>${p.watt} W</td>
        <td>${p.jam} jam</td>
        <td>${"★".repeat(p.prioritas)}</td>
        <td><strong>${rupiah(p.biayaBulanan(tarifAktif))}</strong></td>
        <td><button onclick="hapusPerangkat(${p.id})" style="background:none;border:none;cursor:pointer;color:#EF4444;font-size:1rem;">Hapus</button></td>
      </tr>
    `).join("");
  }
  const jp = document.getElementById("jumlahPerangkat");
  if (jp) jp.innerText = `${perangkatList.length} perangkat aktif`;
  simpanPerangkatUser();
  if (typeof renderChartKategori === "function") renderChartKategori();
  if (typeof renderChartTopPerangkat === "function") renderChartTopPerangkat();
}

function updateMetrics() {
  const inputAnggaran = document.getElementById("inputAnggaran");
  if (!inputAnggaran) return;
  const anggaran = parseRibuan(inputAnggaran.value);
  const totalBiaya = perangkatList.reduce((sum, p) => sum + p.biayaBulanan(tarifAktif), 0);
  const sisa = Math.max(0, anggaran - totalBiaya);
  animateValue(document.getElementById("metricTotalBiaya"), 0, totalBiaya);
  animateValue(document.getElementById("metricSisa"), 0, sisa);
  const persen = anggaran > 0 ? Math.min(100, (totalBiaya / anggaran) * 100) : 0;
  const bar = document.getElementById("budgetProgress");
  if (bar) {
    bar.style.width = `${persen}%`;
    bar.style.background = persen >= 100
      ? "linear-gradient(90deg, #EF4444, #DC2626)"
      : "linear-gradient(90deg, var(--primary), var(--accent))";
    const ms = document.getElementById("metricSisa");
    if (ms) ms.style.color = persen >= 100 ? "#EF4444" : "";
  }
  const alertBox = document.getElementById("budgetAlert");
  const alertTitle = document.getElementById("alertTitle");
  const alertMessage = document.getElementById("alertMessage");
  if (alertBox && alertTitle && alertMessage) {
    const rasio = anggaran > 0 ? (totalBiaya / anggaran) * 100 : 0;
    if (rasio > 100) {
      alertBox.style.display = "flex";
      alertBox.className = "alert-banner glass danger";
      alertTitle.innerText = "Anggaran terlampaui";
      alertMessage.innerText = `Tagihan Anda (${rupiah(totalBiaya)}) melebihi anggaran sebesar ${rupiah(totalBiaya - anggaran)}. Segera lakukan optimasi.`;
    } else if (rasio >= 80) {
      alertBox.style.display = "flex";
      alertBox.className = "alert-banner glass warning";
      alertTitle.innerText = "Anggaran hampir habis";
      alertMessage.innerText = `Penggunaan listrik Anda sudah mencapai ${rasio.toFixed(0)}% dari anggaran.`;
    } else {
      alertBox.style.display = "none";
    }
  }
  if (typeof renderChartKategori === "function") renderChartKategori();
  if (typeof renderChartTopPerangkat === "function") renderChartTopPerangkat();
}

function initTheme() {
  const themeToggle = document.getElementById("themeToggle");
  const iconMoon = document.getElementById("iconMoon");
  const iconSun = document.getElementById("iconSun");
  if (!themeToggle) return;
  const saved = localStorage.getItem("wattwise-theme");
  if (saved === "light") {
    document.body.classList.remove("dark");
    document.body.classList.add("light");
    if (iconMoon) iconMoon.style.display = "block";
    if (iconSun) iconSun.style.display = "none";
  } else {
    document.body.classList.remove("light");
    document.body.classList.add("dark");
    if (iconMoon) iconMoon.style.display = "none";
    if (iconSun) iconSun.style.display = "block";
  }
  themeToggle.addEventListener("click", () => {
    if (document.body.classList.contains("dark")) {
      document.body.classList.remove("dark");
      document.body.classList.add("light");
      if (iconMoon) iconMoon.style.display = "block";
      if (iconSun) iconSun.style.display = "none";
      localStorage.setItem("wattwise-theme", "light");
    } else {
      document.body.classList.remove("light");
      document.body.classList.add("dark");
      if (iconMoon) iconMoon.style.display = "none";
      if (iconSun) iconSun.style.display = "block";
      localStorage.setItem("wattwise-theme", "dark");
    }
  });
}

function loadProfile() {
  const saved = localStorage.getItem("wattwise-profile");
  if (saved) {
    try { userProfile = { ...userProfile, ...JSON.parse(saved) }; } catch {}
  }
  const greeting = document.getElementById("greetingText");
  if (greeting) greeting.innerText = `Halo, ${userProfile.nama}`;
  const inisial = (userProfile.nama || "Pengguna").split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase();
  const avatar = document.getElementById("userAvatar");
  if (avatar) avatar.innerText = inisial || "US";
}

function runOptimasi() {
  const inputEl = document.getElementById("inputAnggaran");
  const anggaran = parseRibuan(inputEl ? inputEl.value : "");
  if (perangkatList.length === 0) { showToast("Daftar perangkat kosong!"); return null; }
  const g = greedyKnapsack(perangkatList, anggaran, tarifAktif);
  const d = dpKnapsack(perangkatList, anggaran, tarifAktif);
  const terpilihDP = d.hasil.terpilih;
  const totalBiayaDP = d.hasil.totalBiaya;
  const totalBiayaAwal = perangkatList.reduce((s, p) => s + p.biayaBulanan(tarifAktif), 0);
  const hemat = Math.max(0, totalBiayaAwal - totalBiayaDP);
  lastResult = {
    perangkat: perangkatList, terpilihDP, totalBiayaDP, totalBiayaAwal,
    hemat, anggaran, g: g.hasil, d: d.hasil, waktuG: g.waktu, waktuD: d.waktu
  };
  return { g, d, terpilihDP, totalBiayaDP, totalBiayaAwal, hemat, anggaran };
}

function renderHasil(hasil) {
  const { g, d, terpilihDP, totalBiayaDP, totalBiayaAwal, hemat, anggaran } = hasil;
  const maxVal = Math.max(totalBiayaAwal, totalBiayaDP, anggaran) || 1;
  const barBefore = document.getElementById("barBefore");
  const barAfter = document.getElementById("barAfter");
  if (barBefore && barAfter) {
    barBefore.style.width = "0%"; barAfter.style.width = "0%";
    setTimeout(() => {
      barBefore.style.width = `${(totalBiayaAwal / maxVal) * 100}%`;
      barAfter.style.width = `${(totalBiayaDP / maxVal) * 100}%`;
    }, 100);
  }
  const vb = document.getElementById("valBefore"); if (vb) vb.innerText = rupiah(totalBiayaAwal);
  const va = document.getElementById("valAfter"); if (va) va.innerText = rupiah(totalBiayaDP);
  const listEl = document.getElementById("listRekomendasi");
  if (listEl) {
    listEl.innerHTML = perangkatList.map(p => {
      const isOn = terpilihDP.some(tp => tp.id === p.id);
      return `<li><span>${p.nama}</span>${isOn ? '<span class="badge-on">✓ Tetap Nyala</span>' : '<span class="badge-off">✕ Matikan</span>'}</li>`;
    }).join("");
  }
  const insightEl = document.getElementById("textInsight");
  if (insightEl) {
    insightEl.innerHTML = hemat > 0
      ? `Sistem berhasil menghemat <strong>${rupiah(hemat)}</strong> per bulan dengan memprioritaskan perangkat wajib dan mematikan perangkat prioritas rendah secara cerdas.`
      : `Seluruh perangkat Anda sudah muat dalam anggaran. Tidak perlu ada pemadaman.`;
  }
  const tek = document.getElementById("tabelTeknisBody");
  if (tek) {
    tek.innerHTML = `
      <tr><td>Optimal (DP)</td><td>${d.waktu.toFixed(3)} ms</td><td>${d.hasil.totalPrioritas} poin</td></tr>
      <tr><td>Cepat (Greedy)</td><td>${g.waktu.toFixed(3)} ms</td><td>${g.hasil.totalPrioritas} poin</td></tr>
    `;
  }
  animateValue(document.getElementById("metricHemat"), 0, hemat);
  const card = document.getElementById("cardHasil");
  if (card) { card.style.display = "block"; card.scrollIntoView({ behavior: "smooth", block: "start" }); }
}

function openSimulasi() {
  if (perangkatList.length === 0) return showToast("Daftar perangkat kosong!");
  const hasil = runOptimasi();
  if (!hasil) return;
  const { g, d, terpilihDP, totalBiayaDP, totalBiayaAwal } = hasil;
  const hematDP = totalBiayaAwal - totalBiayaDP;
  const hematG = totalBiayaAwal - g.hasil.totalBiaya;
  const skorDP = d.hasil.totalPrioritas;
  const skorG = g.hasil.totalPrioritas;
  const dpLebihBaik = skorDP >= skorG;
  const grid = document.getElementById("scenarioGrid");
  grid.innerHTML = `
    <div class="scenario-card ${dpLebihBaik ? 'recommended' : ''}">
      ${dpLebihBaik ? '<span class="scenario-badge">Rekomendasi</span>' : ''}
      <div class="scenario-title">Skenario A: Optimal</div>
      <div class="scenario-desc" style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.5rem;">Prioritas maksimal, perangkat utuh</div>
      <div class="scenario-stats">
        <div class="scenario-stat"><span>Perangkat Nyala</span><strong>${terpilihDP.length} dari ${perangkatList.length}</strong></div>
        <div class="scenario-stat"><span>Skor Prioritas</span><strong>${skorDP} poin</strong></div>
        <div class="scenario-stat"><span>Total Biaya</span><strong>${rupiah(totalBiayaDP)}</strong></div>
        <div class="scenario-stat"><span>Penghematan</span><strong class="text-green">${rupiah(hematDP)}</strong></div>
      </div>
      <button class="btn-apply" onclick="terapkanSkenario('optimal')">Terapkan Skenario A</button>
    </div>
    <div class="scenario-card ${!dpLebihBaik ? 'recommended' : ''}">
      ${!dpLebihBaik ? '<span class="scenario-badge">Rekomendasi</span>' : ''}
      <div class="scenario-title">Skenario B: Cepat</div>
      <div class="scenario-desc" style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.5rem;">Prioritas tertinggi diproses lebih dulu</div>
      <div class="scenario-stats">
        <div class="scenario-stat"><span>Perangkat Nyala</span><strong>${g.hasil.terpilih.length} dari ${perangkatList.length}</strong></div>
        <div class="scenario-stat"><span>Skor Prioritas</span><strong>${skorG} poin</strong></div>
        <div class="scenario-stat"><span>Total Biaya</span><strong>${rupiah(g.hasil.totalBiaya)}</strong></div>
        <div class="scenario-stat"><span>Penghematan</span><strong class="text-green">${rupiah(hematG)}</strong></div>
      </div>
      <button class="btn-apply" onclick="terapkanSkenario('cepat')">Terapkan Skenario B</button>
    </div>
  `;
  const rek = document.getElementById("textRekomendasiSkenario");
  if (rek) {
    rek.innerHTML = dpLebihBaik
      ? `WattWise merekomendasikan <strong>Skenario A (Optimal)</strong> karena memberikan skor prioritas lebih tinggi (<strong>${skorDP} poin</strong>) dan penghematan maksimal <strong>${rupiah(hematDP)}</strong>.`
      : `WattWise merekomendasikan <strong>Skenario B (Cepat)</strong> karena menghasilkan prioritas lebih tinggi (<strong>${skorG} poin</strong>) dengan penghematan <strong>${rupiah(hematG)}</strong>.`;
  }
  document.getElementById("modalSimulasi").style.display = "flex";
}

window.terapkanSkenario = (mode) => {
  if (!lastResult) return;
  const terpilih = mode === "optimal" ? lastResult.terpilihDP : lastResult.g.terpilih;
  const totalBiayaDP = terpilih.reduce((s, p) => s + p.biayaBulanan(tarifAktif), 0);
  renderHasil({
    g: { hasil: lastResult.g, waktu: lastResult.waktuG },
    d: { hasil: lastResult.d, waktu: lastResult.waktuD },
    terpilihDP: terpilih,
    totalBiayaDP,
    totalBiayaAwal: lastResult.totalBiayaAwal,
    hemat: lastResult.totalBiayaAwal - totalBiayaDP,
    anggaran: lastResult.anggaran
  });
  const listEl = document.getElementById("listRekomendasi");
  if (listEl) {
    listEl.innerHTML = perangkatList.map(p => {
      const isOn = terpilih.some(tp => tp.id === p.id);
      return `<li><span>${p.nama}</span>${isOn ? '<span class="badge-on">✓ Tetap Nyala</span>' : '<span class="badge-off">✕ Matikan</span>'}</li>`;
    }).join("");
  }
  lastResult.terpilihDP = terpilih;
  lastResult.totalBiayaDP = totalBiayaDP;
  lastResult.hemat = lastResult.totalBiayaAwal - totalBiayaDP;
  closeSimulasi();
  showToast(`Skenario ${mode === 'optimal' ? 'A (Optimal)' : 'B (Cepat)'} berhasil diterapkan!`);
};

function buildPrintReport() {
  if (!lastResult) return;
  const { perangkat, terpilihDP, totalBiayaDP, totalBiayaAwal, hemat, anggaran } = lastResult;
  const tgl = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  document.getElementById("reportDate").innerText = tgl;
  document.getElementById("reportSummary").innerHTML = `
    <div class="summary-card"><div class="label">Total Tagihan Awal</div><div class="value">${rupiah(totalBiayaAwal)}</div></div>
    <div class="summary-card"><div class="label">Tagihan Setelah Optimasi</div><div class="value">${rupiah(totalBiayaDP)}</div></div>
    <div class="summary-card"><div class="label">Total Penghematan</div><div class="value green">${rupiah(hemat)}</div></div>
  `;
  const tbody = document.querySelector("#reportTable tbody");
  tbody.innerHTML = perangkat.map(p => {
    const isOn = terpilihDP.some(tp => tp.id === p.id);
    return `<tr>
      <td>${p.nama}</td><td>${p.watt} W</td><td>${p.jam} jam</td>
      <td>${"★".repeat(p.prioritas)}</td>
      <td class="${isOn ? 'tag-on' : 'tag-off'}">${isOn ? '✓ Tetap Nyala' : '✕ Dimatikan'}</td>
      <td>${rupiah(p.biayaBulanan(tarifAktif))}</td>
    </tr>`;
  }).join("");
  document.getElementById("reportInsight").innerHTML = `
    <strong>Ringkasan:</strong> Dari total ${perangkat.length} perangkat,
    WattWise merekomendasikan <strong>${terpilihDP.length} perangkat tetap nyala</strong>
    dalam anggaran ${rupiah(anggaran)}. Penghematan bulanan Anda: <strong>${rupiah(hemat)}</strong>.
  `;
}

// ===== SWITCH TAB — SATU DEFINISI SAJA =====
window.switchTab = function (tab) {
  const views = ['viewDashboard', 'viewHistory', 'viewGraph'];
  const navs  = ['navDashboard', 'navHistory', 'navGraph'];

  views.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  navs.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });

  if (tab === 'dashboard') {
    const v = document.getElementById('viewDashboard');
    const n = document.getElementById('navDashboard');
    if (v) v.style.display = 'flex';
    if (n) n.classList.add('active');
  } else if (tab === 'history') {
    const v = document.getElementById('viewHistory');
    const n = document.getElementById('navHistory');
    if (v) v.style.display = 'flex';
    if (n) n.classList.add('active');
    renderTree();
    renderHistory();
    renderChartRiwayat();
    renderChartKategoriRiwayat();
  } else if (tab === 'graph') {
    const v = document.getElementById('viewGraph');
    const n = document.getElementById('navGraph');
    if (v) v.style.display = 'flex';
    if (n) n.classList.add('active');
    // Denah digambar oleh denah.js; di sini cukup reset status teks
    const tl = document.getElementById('textTotalLeak');
    const tm = document.getElementById('textMST');
    const bf = document.getElementById('btnFixLeak');
    if (tl) tl.innerText = "Belum dipindai.";
    if (tm) tm.innerText = "—";
    if (bf) bf.disabled = true;
  }
};

function renderTree() {
  const container = document.getElementById('treeContainer');
  if (!container) return;
  if (perangkatList.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem;">Belum ada perangkat.</p>';
    return;
  }
  const kategoriMap = {};
  perangkatList.forEach(p => {
    const kat = p.kategori || 'Lainnya';
    if (!kategoriMap[kat]) kategoriMap[kat] = [];
    kategoriMap[kat].push(p);
  });
  let html = '';
  Object.keys(kategoriMap).forEach(kat => {
    const items = kategoriMap[kat];
    html += `
      <div class="tree-node">
        <div class="tree-header" onclick="this.nextElementSibling.classList.toggle('collapsed')">
          <span>${kat}</span><span class="tree-badge">${items.length} Item</span>
        </div>
        <div class="tree-children">
          ${items.map(p => `
            <div class="tree-node">
              <div class="tree-header" style="font-weight:400; cursor:default; color:var(--text-muted);">
                <span>${p.nama} (${p.watt}W)</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
}

function simpanRiwayat(anggaran, hemat, perangkatNyala) {
  const key = getUserKey("history");
  let history = JSON.parse(localStorage.getItem(key) || '[]');
  const newEntry = { tanggal: new Date().toISOString(), anggaran, hemat, perangkatNyala };
  history.unshift(newEntry);
  if (history.length > 10) history = history.slice(0, 10);
  localStorage.setItem(key, JSON.stringify(history));
  if (isLoggedIn()) {
    apiFetch("/riwayat", {
      method: "POST",
      body: JSON.stringify({ anggaran, hemat, perangkat_nyala: perangkatNyala })
    }).catch(err => console.warn("Gagal simpan riwayat ke server:", err.message));
  }
}

function renderHistory() {
  const container = document.getElementById('historyList');
  if (!container) return;
  const key = getUserKey("history");
  const history = JSON.parse(localStorage.getItem(key) || '[]');
  if (history.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem; text-align:center; padding:1rem;">Belum ada riwayat optimasi.</p>';
    return;
  }
  container.innerHTML = history.map(h => {
    const tgl = new Date(h.tanggal).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `
      <div class="history-item">
        <span class="history-date">${tgl}</span>
        <div>Anggaran: <strong>${rupiah(h.anggaran)}</strong></div>
        <div class="history-stats">
          <span>${h.perangkatNyala} Perangkat Nyala</span>
          <span class="hemat">Hemat ${rupiah(h.hemat)}</span>
        </div>
      </div>
    `;
  }).join('');
}

window.hapusRiwayat = () => {
  if (confirm("Hapus semua riwayat optimasi?")) {
    localStorage.removeItem(getUserKey("history"));
    renderHistory();
    renderChartRiwayat();
    showToast("Riwayat dihapus");
  }
};

// ===== EVENTS =====
function initEvents() {
  const formTambah = document.getElementById("formTambah");
  if (formTambah) {
    formTambah.addEventListener("submit", (e) => {
      e.preventDefault();
      const rawKat = document.getElementById("inKategori") ? document.getElementById("inKategori").value.trim() : "";
      const kategori = rawKat || "Lainnya";
      perangkatList.push(new Perangkat(
        idCounter++,
        document.getElementById("inNama").value.trim(),
        +document.getElementById("inWatt").value,
        +document.getElementById("inJam").value,
        +document.getElementById("inPrioritas").value,
        kategori
      ));
      renderTabel(); updateMetrics(); closeModal(); e.target.reset();
      showToast("Perangkat berhasil ditambahkan");
    });
  }

  const formProfil = document.getElementById("formProfil");
  if (formProfil) {
    formProfil.addEventListener("submit", async (e) => {
      e.preventDefault();
      userProfile.nama = document.getElementById("inProfilNama").value;
      userProfile.targetHemat = parseRibuan(document.getElementById("inProfilTarget").value);
      userProfile.rumah = document.getElementById("inProfilRumah").value;
      localStorage.setItem("wattwise-profile", JSON.stringify(userProfile));
      loadProfile(); closeProfileModal();
      showToast("Profil berhasil diperbarui!");
      if (isLoggedIn()) {
        try {
          await apiFetch("/auth/me", {
            method: "PUT",
            body: JSON.stringify({
              nama: userProfile.nama,
              rumah: userProfile.rumah,
              target_hemat: userProfile.targetHemat
            })
          });
        } catch (err) { console.warn("Gagal sinkron profil:", err.message); }
      }
    });
  }

  const inProfilTarget = document.getElementById("inProfilTarget");
  if (inProfilTarget) {
    inProfilTarget.addEventListener("input", () => {
      inProfilTarget.value = formatRibuan(inProfilTarget.value);
    });
  }

  const inputAnggaran = document.getElementById("inputAnggaran");
  const sliderAnggaran = document.getElementById("sliderAnggaran");

  if (inputAnggaran) {
    inputAnggaran.addEventListener("input", () => {
      const pos = inputAnggaran.selectionStart;
      const raw = inputAnggaran.value;
      const formatted = formatRibuan(raw);
      const digitsBeforeCursor = raw.slice(0, pos).replace(/\D/g, "").length;
      inputAnggaran.value = formatted;

      let newPos = 0, count = 0;
      for (let i = 0; i < formatted.length; i++) {
        if (formatted[i] !== ".") count++;
        if (count >= digitsBeforeCursor) { newPos = i + 1; break; }
      }
      if (digitsBeforeCursor === 0) newPos = 0;
      inputAnggaran.setSelectionRange(newPos, newPos);

      const nilai = parseRibuan(formatted);
      if (sliderAnggaran) sliderAnggaran.value = nilai;
      updateMetrics();

      if (document.getElementById("cardHasil")?.style.display === "block") {
        clearTimeout(window._simTimeout);
        window._simTimeout = setTimeout(() => {
          const hasil = runOptimasi();
          if (hasil) renderHasil(hasil);
        }, 200);
      }
    });
  }

  if (sliderAnggaran) {
    sliderAnggaran.addEventListener("input", (e) => {
      const nilai = +e.target.value;
      if (inputAnggaran) inputAnggaran.value = formatRibuan(nilai);
      updateMetrics();
      if (document.getElementById("cardHasil")?.style.display === "block") {
        clearTimeout(window._simTimeout);
        window._simTimeout = setTimeout(() => {
          const hasil = runOptimasi();
          if (hasil) renderHasil(hasil);
        }, 200);
      }
    });
  }

  const btnOptimasi = document.getElementById("btnOptimasi");
  if (btnOptimasi) {
    btnOptimasi.addEventListener("click", () => {
      const btn = btnOptimasi;
      btn.innerHTML = 'Menganalisis...';
      btn.disabled = true;
      setTimeout(() => {
        try {
          const hasil = runOptimasi();
          if (hasil) {
            renderHasil(hasil);
            showToast(`Berhasil hemat ${rupiah(hasil.hemat)}!`);
            simpanRiwayat(hasil.anggaran, hasil.hemat, hasil.terpilihDP.length);
          }
        } catch (err) {
          console.error(err); showToast("Terjadi kesalahan.");
        } finally {
          btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg> Jalankan Optimasi';
          btn.disabled = false;
        }
      }, 600);
    });
  }

  const btnSimulasi = document.getElementById("btnSimulasi");
  if (btnSimulasi) btnSimulasi.addEventListener("click", openSimulasi);

  const btnExport = document.getElementById("btnExportPDF");
  if (btnExport) {
    btnExport.addEventListener("click", () => {
      if (!lastResult) return showToast("Lakukan optimasi dulu!");
      buildPrintReport();
      showToast("Menyiapkan dokumen... Pilih 'Save as PDF' pada dialog.");
      setTimeout(() => { window.print(); }, 300);
    });
  }
}

// ===== AUTH =====
function isLoggedIn() {
  return !!localStorage.getItem("wattwise-token");
}

window.logout = () => {
  if (confirm("Yakin ingin keluar dari akun?")) {
    localStorage.removeItem("wattwise-token");
    localStorage.removeItem("wattwise-session");
    perangkatList = [];
    lastResult = null;
    userProfile = { nama: "Pengguna", targetHemat: 0, rumah: "Rumah Utama", email: "" };
    document.getElementById("appShell").style.display = "none";
    document.getElementById("loginPage").style.display = "flex";
    const fl = document.getElementById("formLogin");
    const fd = document.getElementById("formDaftar");
    if (fl) fl.reset();
    if (fd) fd.reset();
    switchAuth("masuk");
    showToast("Anda telah keluar.");
  }
};

window.switchAuth = (mode) => {
  const formLogin = document.getElementById("formLogin");
  const formDaftar = document.getElementById("formDaftar");
  const tabMasuk = document.getElementById("tabMasuk");
  const tabDaftar = document.getElementById("tabDaftar");
  const hint = document.getElementById("loginHint");
  if (!formLogin || !formDaftar) return;
  if (mode === "daftar") {
    formLogin.style.display = "none";
    formDaftar.style.display = "block";
    tabMasuk.classList.remove("active");
    tabDaftar.classList.add("active");
    if (hint) hint.innerHTML = 'Sudah punya akun? Klik tab <strong>Masuk</strong> di atas.';
  } else {
    formLogin.style.display = "block";
    formDaftar.style.display = "none";
    tabDaftar.classList.remove("active");
    tabMasuk.classList.add("active");
    if (hint) hint.innerHTML = 'Belum punya akun? Klik tab <strong>Daftar</strong> di atas.';
  }
};

function masukKeAplikasi(user, token) {
  localStorage.setItem("wattwise-token", token);
  localStorage.setItem("wattwise-session", "active");
  userProfile = {
    nama: user.nama || "Pengguna",
    targetHemat: user.target_hemat || 0,
    rumah: user.rumah || "Rumah Utama",
    email: user.email,
    dayaListrik: user.daya_listrik || 2200
  };
  localStorage.setItem("wattwise-profile", JSON.stringify(userProfile));

  const savedPerangkat = localStorage.getItem(getUserKey("perangkat"));
  if (savedPerangkat) {
    try {
      const arr = JSON.parse(savedPerangkat);
      perangkatList = arr.map(p => new Perangkat(p.id, p.nama, p.watt, p.jam, p.prioritas, p.kategori));
      idCounter = perangkatList.length > 0 ? Math.max(...perangkatList.map(p => p.id), 0) + 1 : 1;
    } catch { perangkatList = []; idCounter = 1; }
  } else { perangkatList = []; idCounter = 1; }

  const cardHasil = document.getElementById("cardHasil");
  if (cardHasil) cardHasil.style.display = "none";
  lastResult = null;

  document.getElementById("loginPage").style.display = "none";
  document.getElementById("appShell").style.display = "block";

  loadProfile();
  renderTabel();
  updateMetrics();
  renderChartKategori();
  renderChartTopPerangkat();
  switchTab("dashboard");

  const inputAnggaranInit = document.getElementById("inputAnggaran");
  if (inputAnggaranInit) {
    inputAnggaranInit.value = formatRibuan(inputAnggaranInit.value);
    const slider = document.getElementById("sliderAnggaran");
    if (slider) slider.value = parseRibuan(inputAnggaranInit.value);
  }

  if (user.daya_listrik) {
    const selDaya = document.getElementById("inDayaListrik");
    if (selDaya) {
      selDaya.value = String(user.daya_listrik);
      if (TARIF_PER_DAYA[user.daya_listrik]) tarifAktif = TARIF_PER_DAYA[user.daya_listrik];
    }
  }
}

function initLogin() {
  const formLogin = document.getElementById("formLogin");
  const formDaftar = document.getElementById("formDaftar");
  if (formLogin) {
    formLogin.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value.trim();
      const password = document.getElementById("loginSandi").value;
      const btn = document.getElementById("btnLoginSubmit");
      if (!email || !password) { showToast("Email dan kata sandi wajib diisi!"); return; }
      const originalHTML = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = "Memeriksa...";
      try {
        const data = await apiFetch("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        masukKeAplikasi(data.user, data.token);
        showToast(`Selamat datang, ${data.user.nama}!`);
      } catch (err) {
        showToast(err.message || "Login gagal");
      } finally {
        btn.disabled = false; btn.innerHTML = originalHTML;
      }
    });
  }
  if (formDaftar) {
    formDaftar.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nama = document.getElementById("daftarNama").value.trim();
      const email = document.getElementById("daftarEmail").value.trim();
      const sandi = document.getElementById("daftarSandi").value;
      const sandi2 = document.getElementById("daftarSandi2").value;
      const btn = document.getElementById("btnDaftarSubmit");
      if (!nama || !email || !sandi) { showToast("Semua field wajib diisi!"); return; }
      if (sandi.length < 6) { showToast("Kata sandi minimal 6 karakter!"); return; }
      if (sandi !== sandi2) { showToast("Konfirmasi kata sandi tidak cocok!"); return; }
      const originalHTML = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = "Mendaftar...";
      try {
        const data = await apiFetch("/auth/register", {
          method: "POST",
          body: JSON.stringify({ nama, email, password: sandi })
        });
        masukKeAplikasi(data.user, data.token);
        showToast(`Akun berhasil dibuat. Selamat datang, ${data.user.nama}!`);
      } catch (err) {
        showToast(err.message || "Registrasi gagal");
      } finally {
        btn.disabled = false; btn.innerHTML = originalHTML;
      }
    });
  }
}

// ===== TARIF DAYA =====
const TARIF_PER_DAYA = {
  450: 415, 900: 605, 1300: 1444.7, 2200: 1444.7,
  3500: 1699.53, 4400: 1699.53, 5500: 1699.53, 6600: 1699.53
};

function initDayaListrik() {
  const selDaya = document.getElementById("inDayaListrik");
  if (!selDaya) return;
  const savedDaya = localStorage.getItem("wattwise-daya");
  if (savedDaya && TARIF_PER_DAYA[savedDaya]) {
    selDaya.value = savedDaya;
    tarifAktif = TARIF_PER_DAYA[savedDaya];
  }
  selDaya.addEventListener("change", () => {
    const daya = selDaya.value;
    tarifAktif = TARIF_PER_DAYA[daya] || 1444.7;
    localStorage.setItem("wattwise-daya", daya);
    renderTabel();
    updateMetrics();
    renderChartKategori();
    renderChartTopPerangkat();
    if (document.getElementById("cardHasil")?.style.display === "block") {
      const hasil = runOptimasi();
      if (hasil) renderHasil(hasil);
    }
    showToast(`Tarif diubah ke Rp ${tarifAktif.toLocaleString("id-ID")}/kWh`);
  });
}

// ===== DIAGRAM =====
const CHART_COLORS = ["#2F7F93", "#C9A66B", "#6B9A7A", "#8A7BA8", "#C26A5E", "#5C86B3", "#A8825C"];

function renderChartKategori() {
  const container = document.getElementById("chartKategori");
  if (!container) return;
  const map = {};
  perangkatList.forEach(p => {
    const kat = p.kategori || "Lainnya";
    map[kat] = (map[kat] || 0) + p.biayaBulanan(tarifAktif);
  });
  const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (total === 0) {
    container.innerHTML = '<div class="chart-empty">Belum ada data perangkat.</div>';
    return;
  }
  const size = 180, cx = size / 2, cy = size / 2, r = 70, strokeW = 26;
  const circumference = 2 * Math.PI * r;
  let offset = 0, paths = "";
  entries.forEach(([kat, val], i) => {
    const frac = val / total;
    const dash = frac * circumference;
    const color = CHART_COLORS[i % CHART_COLORS.length];
    paths += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})" style="transition:stroke-dasharray .6s ease"><title>${kat}: ${rupiah(val)}</title></circle>`;
    offset += dash;
  });
  const legend = entries.map(([kat, val], i) => `
    <div class="chart-legend-item">
      <span class="chart-legend-dot" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span>
      ${kat} — <strong>${rupiah(val)}</strong> (${((val / total) * 100).toFixed(0)}%)
    </div>`).join("");
  container.innerHTML = `
    <div>
      <svg viewBox="0 0 ${size} ${size}" width="180" height="180" style="margin:0 auto">
        ${paths}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-main)" font-size="13" font-weight="600">Total</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="var(--text-main)" font-size="15" font-weight="800">${rupiah(total)}</text>
      </svg>
      <div class="chart-legend">${legend}</div>
    </div>`;
}

function renderChartTopPerangkat() {
  const container = document.getElementById("chartTopPerangkat");
  if (!container) return;
  const top = [...perangkatList]
    .map(p => ({ nama: p.nama, biaya: p.biayaBulanan(tarifAktif) }))
    .sort((a, b) => b.biaya - a.biaya)
    .slice(0, 5);
  if (top.length === 0) {
    container.innerHTML = '<div class="chart-empty">Belum ada data perangkat.</div>';
    return;
  }
  const max = Math.max(...top.map(t => t.biaya), 1);
  const rowH = 46, padL = 12, padR = 12, svgW = 360;
  const svgH = top.length * rowH + 20;
  let bars = "";
  top.forEach((item, i) => {
    const y = i * rowH + 12;
    const barW = ((svgW - padL - padR) * item.biaya) / max;
    const color = CHART_COLORS[i % CHART_COLORS.length];
    bars += `
      <text x="${padL}" y="${y + 4}" fill="var(--text-main)" font-size="12" font-weight="600">${item.nama.length > 22 ? item.nama.slice(0, 20) + "…" : item.nama}</text>
      <rect x="${padL}" y="${y + 12}" width="${svgW - padL - padR}" height="16" rx="4" fill="var(--glass-hover)"></rect>
      <rect x="${padL}" y="${y + 12}" width="${Math.max(barW, 4)}" height="16" rx="4" fill="${color}" style="transition:width .6s ease"><title>${rupiah(item.biaya)}</title></rect>
      <text x="${svgW - padR}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11" font-weight="600">${rupiah(item.biaya)}</text>`;
  });
  container.innerHTML = `<svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%;height:auto">${bars}</svg>`;
}

function renderChartRiwayat() {
  const container = document.getElementById("chartRiwayat");
  if (!container) return;
  const history = JSON.parse(localStorage.getItem(getUserKey("history")) || "[]");
  if (history.length === 0) {
    container.innerHTML = '<div class="chart-empty">Belum ada riwayat optimasi. Jalankan optimasi dulu.</div>';
    return;
  }
  const items = history.slice().reverse();
  const max = Math.max(...items.map(h => h.hemat), 1);
  const svgW = 420, svgH = 240;
  const padL = 20, padR = 20, padT = 20, padB = 50;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;
  const barW = Math.max(18, (chartW / items.length) * 0.55);
  const gap = (chartW - barW * items.length) / (items.length + 1);
  let bars = "";
  items.forEach((h, i) => {
    const barH = (h.hemat / max) * chartH;
    const x = padL + gap + i * (barW + gap);
    const y = padT + chartH - barH;
    const d = new Date(h.tanggal);
    const label = `${d.getDate()}/${d.getMonth() + 1}`;
    bars += `
      <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="var(--success)" opacity="0.85" style="transition:height .5s ease"><title>${rupiah(h.hemat)}</title></rect>
      <text x="${x + barW / 2}" y="${svgH - padB + 16}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${label}</text>
      <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" fill="var(--text-main)" font-size="10" font-weight="700">${Math.round(h.hemat / 1000)}k</text>`;
  });
  container.innerHTML = `
    <div>
      <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%;height:auto">
        <line x1="${padL}" y1="${padT + chartH}" x2="${svgW - padR}" y2="${padT + chartH}" stroke="var(--glass-border)" stroke-width="1"/>
        ${bars}
      </svg>
      <p style="text-align:center;color:var(--text-muted);font-size:.82rem;margin-top:.4rem;">
        Total penghematan tersimpan: <strong>${rupiah(history.reduce((s, h) => s + h.hemat, 0))}</strong>
      </p>
    </div>`;
}

function renderChartKategoriRiwayat() {
  const container = document.getElementById("chartKategoriRiwayat");
  if (!container) return;
  const map = {};
  perangkatList.forEach(p => {
    const kat = p.kategori || "Lainnya";
    map[kat] = (map[kat] || 0) + 1;
  });
  const entries = Object.entries(map);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (total === 0) {
    container.innerHTML = '<div class="chart-empty">Belum ada perangkat.</div>';
    return;
  }
  const size = 180, cx = 90, cy = 90, r = 70, strokeW = 26;
  const circumference = 2 * Math.PI * r;
  let offset = 0, paths = "";
  entries.forEach(([kat, count], i) => {
    const frac = count / total;
    const dash = frac * circumference;
    const color = CHART_COLORS[i % CHART_COLORS.length];
    paths += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>${kat}: ${count} perangkat</title></circle>`;
    offset += dash;
  });
  const legend = entries.map(([kat, count], i) => `
    <div class="chart-legend-item">
      <span class="chart-legend-dot" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span>
      ${kat} — <strong>${count} perangkat</strong>
    </div>`).join("");
  container.innerHTML = `
    <div>
      <svg viewBox="0 0 ${size} ${size}" width="180" height="180" style="margin:0 auto">
        ${paths}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-main)" font-size="13" font-weight="600">Total</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="var(--text-main)" font-size="15" font-weight="800">${total} unit</text>
      </svg>
      <div class="chart-legend">${legend}</div>
    </div>`;
}

// ===== ANIMASI =====
function initRipple() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-primary, .btn-apply, .btn-outline");
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.style.width = ripple.style.height = size + "px";
    ripple.style.left = (e.clientX - rect.left - size / 2) + "px";
    ripple.style.top = (e.clientY - rect.top - size / 2) + "px";
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 650);
  });
}
function popMetric(el) {
  if (!el) return;
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
}
function applyStagger() {
  document.querySelectorAll(".metrics-grid, .charts-grid").forEach(el => el.classList.add("stagger"));
}
function initParticles() {
  if (document.querySelector(".particles")) return;
  const wrap = document.createElement("div");
  wrap.className = "particles";
  for (let i = 0; i < 16; i++) {
    const p = document.createElement("span");
    p.className = "particle";
    p.style.left = Math.random() * 100 + "vw";
    p.style.animationDuration = (9 + Math.random() * 10) + "s";
    p.style.animationDelay = (Math.random() * 8) + "s";
    const size = 3 + Math.random() * 5;
    p.style.width = p.style.height = size + "px";
    p.style.opacity = 0.12 + Math.random() * 0.22;
    wrap.appendChild(p);
  }
  document.body.appendChild(wrap);
}
function initCardTilt() {
  document.querySelectorAll(".charts-grid > .card").forEach(card => {
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform =
        `perspective(900px) rotateX(${(-y * 3).toFixed(2)}deg) rotateY(${(x * 3).toFixed(2)}deg) translateY(-4px)`;
    });
    card.addEventListener("mouseleave", () => { card.style.transform = ""; });
  });
}
function initAnimations() {
  initRipple();
  applyStagger();
  initParticles();
  initCardTilt();
}

// ===== INIT =====
document.addEventListener("DOMContentLoaded", async () => {
  try {
    initLogin();
    initDayaListrik();
    initTheme();
    loadAccentColor();
    initEvents();
    setDate();
    renderTabel();
    updateMetrics();
    loadProfile();
    renderChartKategori();
    renderChartTopPerangkat();

    const inputAnggaranInit = document.getElementById("inputAnggaran");
    if (inputAnggaranInit) {
      inputAnggaranInit.value = formatRibuan(inputAnggaranInit.value);
      const slider = document.getElementById("sliderAnggaran");
      if (slider) slider.value = parseRibuan(inputAnggaranInit.value);
    }

    if (isLoggedIn()) {
      try {
        const data = await apiFetch("/auth/me");
        masukKeAplikasi(data.user, localStorage.getItem("wattwise-token"));
      } catch {
        localStorage.removeItem("wattwise-token");
        localStorage.removeItem("wattwise-session");
        document.getElementById("loginPage").style.display = "flex";
        document.getElementById("appShell").style.display = "none";
      }
    } else {
      document.getElementById("loginPage").style.display = "flex";
      document.getElementById("appShell").style.display = "none";
    }

    setTimeout(initAnimations, 60);
    console.log("WattWise siap dijalankan!");
  } catch (e) {
    console.error("Gagal inisialisasi:", e);
  }
});