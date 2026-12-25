import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Jika pakai hosting cloud (Neon, Supabase, Railway), tambahkan:
  // ssl: { rejectUnauthorized: false }
});

pool.on("error", (err) => {
  console.error("❌ PostgreSQL pool error:", err.message);
});

export async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (process.env.NODE_ENV !== "production") {
    console.log(`🗄️  query (${duration}ms):`, text.slice(0, 70));
  }
  return res;
}