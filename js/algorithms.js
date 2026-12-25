import { ukurWaktu } from "./utils.js";

// ============ SORTING LANJUTAN: Merge Sort ============
export function mergeSort(arr, keyFn, desc = true) {
  if (arr.length <= 1) return arr;
  const mid = Math.floor(arr.length / 2);
  const L = mergeSort(arr.slice(0, mid), keyFn, desc);
  const R = mergeSort(arr.slice(mid), keyFn, desc);

  const out = [];
  let i = 0, j = 0;
  while (i < L.length && j < R.length) {
    const cond = desc
      ? keyFn(L[i]) >= keyFn(R[j])
      : keyFn(L[i]) <= keyFn(R[j]);
    if (cond) out.push(L[i++]);
    else out.push(R[j++]);
  }
  return out.concat(L.slice(i)).concat(R.slice(j));
}

// ============ GREEDY: Fractional Knapsack ============
export function greedyKnapsack(perangkat, anggaran, tarif) {
  return ukurWaktu(() => {
    // 1. Hitung rasio prioritas / biaya
    const denganRasio = perangkat.map((p) => ({
      p,
      rasio: p.prioritas / p.biayaBulanan(tarif),
    }));

    // 2. Sorting descending (Merge Sort O(n log n))
    const sorted = mergeSort(denganRasio, (x) => x.rasio, true);

    // 3. Ambil selama anggaran cukup
    let sisa = anggaran;
    let totalPrioritas = 0;
    const terpilih = [];
    for (const { p } of sorted) {
      const biaya = p.biayaBulanan(tarif);
      if (biaya <= sisa) {
        terpilih.push(p);
        sisa -= biaya;
        totalPrioritas += p.prioritas;
      }
    }
    return {
      terpilih,
      totalBiaya: anggaran - sisa,
      totalPrioritas,
    };
  });
}

// ============ DYNAMIC PROGRAMMING: 0/1 Knapsack ============
export function dpKnapsack(perangkat, anggaran, tarif, skala = 1000) {
  return ukurWaktu(() => {
    const n = perangkat.length;
    // Konversi anggaran ke satuan ribuan agar tabel wajar
    const B = Math.floor(anggaran / skala);
    const biaya = perangkat.map((p) =>
      Math.max(1, Math.floor(p.biayaBulanan(tarif) / skala))
    );
    const nilai = perangkat.map((p) => p.prioritas);

    // Array 2D: (n+1) x (B+1)
    const DP = Array.from({ length: n + 1 }, () =>
      new Array(B + 1).fill(0)
    );

    // Isi tabel DP
    for (let i = 1; i <= n; i++) {
      for (let b = 0; b <= B; b++) {
        if (biaya[i - 1] <= b) {
          DP[i][b] = Math.max(
            DP[i - 1][b],
            nilai[i - 1] + DP[i - 1][b - biaya[i - 1]]
          );
        } else {
          DP[i][b] = DP[i - 1][b];
        }
      }
    }

    // Backtrack
    const terpilih = [];
    let b = B;
    for (let i = n; i >= 1; i--) {
      if (DP[i][b] !== DP[i - 1][b]) {
        terpilih.push(perangkat[i - 1]);
        b -= biaya[i - 1];
      }
    }

    const totalBiaya = terpilih.reduce(
      (s, p) => s + p.biayaBulanan(tarif),
      0
    );

    return {
      terpilih,
      totalBiaya,
      totalPrioritas: DP[n][B],
      tabelDP: DP, // untuk visualisasi
    };
  });
}

// ============ BRUTE FORCE (pembanding) ============
export function bruteForce(perangkat, anggaran, tarif) {
  return ukurWaktu(() => {
    const n = perangkat.length;
    const totalKombinasi = 1 << n; // 2^n
    let bestPrioritas = 0;
    let bestKombinasi = [];

    for (let mask = 0; mask < totalKombinasi; mask++) {
      let biaya = 0, prio = 0;
      const kombinasi = [];
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          biaya += perangkat[i].biayaBulanan(tarif);
          prio += perangkat[i].prioritas;
          kombinasi.push(perangkat[i]);
        }
      }
      if (biaya <= anggaran && prio > bestPrioritas) {
        bestPrioritas = prio;
        bestKombinasi = kombinasi;
      }
    }
    return {
      terpilih: bestKombinasi,
      totalPrioritas: bestPrioritas,
      totalBiaya: bestKombinasi.reduce(
        (s, p) => s + p.biayaBulanan(tarif),
        0
      ),
    };
  });
}