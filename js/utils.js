// Format Rupiah
export const rupiah = (n) =>
  "Rp " + Math.round(n).toLocaleString("id-ID");

// Timer eksekusi (untuk kompleksitas)
export function ukurWaktu(fn) {
  const t0 = performance.now();
  const hasil = fn();
  const t1 = performance.now();
  return { hasil, waktu: t1 - t0 }; // ms
}

export const rupiahPerKWh = 1444.7; // tarif PLN rata-rata