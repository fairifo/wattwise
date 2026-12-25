class Perangkat {
  constructor(id, nama, watt, jam, prioritas, kategori = "Lainnya") {
    this.id = id;
    this.nama = nama;
    this.watt = watt;          // integer
    this.jam = jam;            // float (jam/hari)
    this.prioritas = prioritas; // 1..5
    this.kategori = kategori;   // string (Kamar, Dapur, dll)
  }

  // Biaya bulanan (Rp) — asumsi 30 hari
  biayaBulanan(tarifPerKWh) {
    const kWh = (this.watt * this.jam) / 1000;
    return kWh * 30 * tarifPerKWh;
  }
}

class TreeNode {
  constructor(nama) {
    this.nama = nama;
    this.children = [];
  }
  addChild(node) {
    this.children.push(node);
    return node;
  }
  traverse(cb, depth = 0) {
    cb(this, depth);
    for (const c of this.children) c.traverse(cb, depth + 1);
  }
}

export { Perangkat, TreeNode };