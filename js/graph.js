// ===== GRAPH: Deteksi konflik perangkat =====
export class KonflikGraph {
  constructor(n) {
    this.n = n;
    this.adj = Array.from({ length: n + 1 }, () => []);
  }
  tambahKonflik(a, b) {
    this.adj[a].push(b);
    this.adj[b].push(a); // undirected
  }
  // Cek apakah ada edge di antara node terpilih
  adaKonflik(terpilihIds) {
    const set = new Set(terpilihIds);
    for (const id of terpilihIds) {
      for (const nb of this.adj[id]) {
        if (set.has(nb) && nb !== id) return [id, nb];
      }
    }
    return null;
  }
  // BFS traversal
  bfs(start, terpilihIds) {
    const set = new Set(terpilihIds);
    const visited = new Set([start]);
    const queue = [start];
    const urutan = [];
    while (queue.length) {
      const v = queue.shift();
      urutan.push(v);
      for (const u of this.adj[v]) {
        if (!visited.has(u) && set.has(u)) {
          visited.add(u);
          queue.push(u);
        }
      }
    }
    return urutan;
  }
}

// ===== MINIMUM SPANNING TREE (Prim) =====
export function primMST(nodes, edges) {
  // nodes: array id (1..n); edges: [{u,v,w}]
  const n = nodes.length;
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const e of edges) {
    adj[e.u].push({ v: e.v, w: e.w });
    adj[e.v].push({ v: e.u, w: e.w });
  }

  const key = new Array(n + 1).fill(Infinity);
  const parent = new Array(n + 1).fill(-1);
  const inMST = new Array(n + 1).fill(false);

  key[nodes[0]] = 0;
  for (let count = 0; count < n; count++) {
    // Selection: cari node key minimum
    let u = -1, min = Infinity;
    for (const v of nodes) {
      if (!inMST[v] && key[v] < min) {
        min = key[v];
        u = v;
      }
    }
    if (u === -1) break;
    inMST[u] = true;

    // update tetangga
    for (const { v, w } of adj[u]) {
      if (!inMST[v] && w < key[v]) {
        key[v] = w;
        parent[v] = u;
      }
    }
  }

  // kumpulkan edge MST
  const mst = [];
  for (const v of nodes) {
    if (parent[v] !== -1) mst.push({ u: parent[v], v, w: key[v] });
  }
  return mst;
}