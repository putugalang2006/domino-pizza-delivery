# AGENTS.md - Domino's Smart Delivery ETA & Route Helper

## Tech Stack
- Backend: Python (FastAPI) + SQLAlchemy + PostgreSQL (Neon) + scikit-learn
- Frontend: HTML + Tailwind CSS (via CDN) + Chart.js
- Auth: Role-based (Admin, Kurir, Pelanggan)

## Aturan Coding & Keamanan
- Database menggunakan PostgreSQL (Neon) melalui environment variable `DATABASE_URL` di file `.env`.
- WAJIB masukkan `.env` ke dalam `.gitignore` dan buat `.env.example` agar kredensial database tidak bocor ke Git.
- Gunakan data dummy yang realistis (200 baris riwayat pengiriman, 5 kurir, 10-15 pesanan aktif).
- Model AI (Random Forest / Linear Regression) wajib benar-benar dilatih dan menghasilkan metrik evaluasi MAE.