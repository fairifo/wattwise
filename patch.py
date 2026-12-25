"""Jalankan dari folder proyek: python patch.py   (file asli disimpan sebagai *.bak, aman dijalankan ulang)"""
import re
from pathlib import Path

def run(path, fn):
    p = Path(path)
    if not p.exists(): print(f"[lewati] {path}"); return
    old = p.read_text(encoding="utf-8"); new = fn(old)
    if new == old: print(f"[tidak berubah] {path}"); return
    Path(str(p) + ".bak").write_text(old, encoding="utf-8"); p.write_text(new, encoding="utf-8"); print(f"[ok] {path}")

PAIRS = [
 ('"⭐".repeat(', '"★".repeat('), ('>🗑</button>', '>Hapus</button>'),
 ('"🚨 Anggaran Terlampaui!"', '"Anggaran terlampaui"'), ('"⚠️ Anggaran Hampir Habis"', '"Anggaran hampir habis"'),
 ("'⏳ Menganalisis...'", "'Menganalisis...'"), (' Optimalkan Tagihan Sekarang', ' Jalankan Optimasi'),
 ('🎯 Skenario A: Optimal', 'Skenario A: Optimal'), ('⚡ Skenario B: Cepat', 'Skenario B: Cepat'),
 ('<strong>💡 Ringkasan:</strong>', '<strong>Ringkasan:</strong>'),
 ('<span class="tree-icon">📁</span>', ''), ('<span class="tree-icon">⚡</span>', ''),
 ('🕒 ${tgl}', '${tgl}'), ('✅ Aliran berhasil diputus!', 'Aliran berhasil diputus!'),
 ('"✅ WattWise siap dijalankan!"', '"WattWise siap dijalankan!"'), ('"❌ Gagal inisialisasi:"', '"Gagal inisialisasi:"'),
 # palet grafik yang lebih kalem
 ('["#2563EB", "#10B981", "#F59E0B", "#8B5CF6", "#EF4444", "#0EA5E9", "#EC4899"]',
  '["#2F7F93", "#C9A66B", "#6B9A7A", "#8A7BA8", "#C26A5E", "#5C86B3", "#A8825C"]'),
 # nilai Rp di bar Top 5: pindah ke baris nama, warna terbaca
 ('<text x="${svgW - padR}" y="${y + 24}" text-anchor="end" fill="var(--glass-bg)" font-size="11" font-weight="700">',
  '<text x="${svgW - padR}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11" font-weight="600">'),
]
def js(s):
    for a, b in PAIRS:
        if a in s: s = s.replace(a, b)
    return s
def html(s): return re.sub(r'<div class="insight-icon">[^<]*</div>\s*', '', s)
run("js/app.js", js); run("index.html", html)