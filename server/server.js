import express from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { query } from "./db.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log('WattWise API berjalan di port ${PORT}');
});
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

app.use(cors());
app.use(express.json());

// ===== HELPER: buat token =====
function buatToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, nama: user.nama },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// ===== MIDDLEWARE: verifikasi token =====
function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Token tidak ada" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Token tidak valid" });
  }
}

// ===== HEALTH CHECK =====
app.get("/api/health", async (req, res) => {
  try {
    await query("SELECT 1");
    res.json({ ok: true, db: "connected" });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ===== SIGN UP =====
app.post("/api/auth/register", async (req, res) => {
  try {
    const { nama, email, password } = req.body;

    if (!nama || !email || !password) {
      return res.status(400).json({ error: "Nama, email, dan password wajib diisi" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password minimal 6 karakter" });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Format email tidak valid" });
    }

    // Cek email sudah terdaftar
    const cek = await query("SELECT id FROM users WHERE email = $1", [email.toLowerCase()]);
    if (cek.rows.length > 0) {
      return res.status(409).json({ error: "Email sudah terdaftar. Silakan masuk." });
    }

    // Hash password
    const hash = await bcrypt.hash(password, 10);

    // Simpan user
    const ins = await query(
      `INSERT INTO users (nama, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, nama, email, rumah, target_hemat, daya_listrik, created_at`,
      [nama.trim(), email.toLowerCase(), hash]
    );

    const user = ins.rows[0];
    const token = buatToken(user);

    res.status(201).json({
      message: "Registrasi berhasil",
      token,
      user
    });
  } catch (e) {
    console.error("Register error:", e);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// ===== LOGIN =====
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email dan password wajib diisi" });
    }

    const result = await query(
      "SELECT * FROM users WHERE email = $1",
      [email.toLowerCase()]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Email atau password salah" });
    }

    const user = result.rows[0];
    const cocok = await bcrypt.compare(password, user.password_hash);
    if (!cocok) {
      return res.status(401).json({ error: "Email atau password salah" });
    }

    const token = buatToken(user);
    delete user.password_hash;

    res.json({
      message: "Login berhasil",
      token,
      user
    });
  } catch (e) {
    console.error("Login error:", e);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// ===== GET PROFIL =====
app.get("/api/auth/me", auth, async (req, res) => {
  try {
    const result = await query(
      "SELECT id, nama, email, rumah, target_hemat, daya_listrik, created_at FROM users WHERE id = $1",
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "User tidak ditemukan" });
    }
    res.json({ user: result.rows[0] });
  } catch (e) {
    console.error("Me error:", e);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// ===== UPDATE PROFIL =====
app.put("/api/auth/me", auth, async (req, res) => {
  try {
    const { nama, rumah, target_hemat, daya_listrik } = req.body;
    const result = await query(
      `UPDATE users
       SET nama = COALESCE($1, nama),
           rumah = COALESCE($2, rumah),
           target_hemat = COALESCE($3, target_hemat),
           daya_listrik = COALESCE($4, daya_listrik),
           updated_at = NOW()
       WHERE id = $5
       RETURNING id, nama, email, rumah, target_hemat, daya_listrik`,
      [nama || null, rumah || null, target_hemat ?? null, daya_listrik ?? null, req.user.id]
    );
    res.json({ user: result.rows[0] });
  } catch (e) {
    console.error("Update profile error:", e);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// ===== SIMPAN RIWAYAT =====
app.post("/api/riwayat", auth, async (req, res) => {
  try {
    const { anggaran, hemat, perangkat_nyala } = req.body;
    const result = await query(
      `INSERT INTO riwayat_optimasi (user_id, anggaran, hemat, perangkat_nyala)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.user.id, anggaran, hemat, perangkat_nyala]
    );
    res.status(201).json({ riwayat: result.rows[0] });
  } catch (e) {
    console.error("Riwayat error:", e);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// ===== AMBIL RIWAYAT =====
app.get("/api/riwayat", auth, async (req, res) => {
  try {
    const result = await query(
      `SELECT * FROM riwayat_optimasi
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [req.user.id]
    );
    res.json({ riwayat: result.rows });
  } catch (e) {
    console.error("Get riwayat error:", e);
    res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// ===== START =====
app.listen(PORT, () => {
  console.log(`🚀 WattWise API berjalan di http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health`);
});