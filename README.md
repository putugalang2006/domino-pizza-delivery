# Domino's Smart Delivery ETA & Route Helper

Sistem informasi manajemen pengiriman berbasis web untuk cabang operasional lokal Domino's Pizza, dilengkapi prediksi ETA berbasis machine learning (scikit-learn) dan pengelompokan rute kurir (Auto-Assign & Batching).

Repo ini saat ini berada pada **Fase 1 — Fondasi & Data**: struktur proyek, koneksi PostgreSQL (Neon), skema database, dan seeder data dummy. Modul AI, logika bisnis, dan antarmuka dikembangkan pada fase berikutnya.

## Ringkasan Kebutuhan dari PRD

| Aspek | Kebutuhan |
|---|---|
| Masalah | ETA statis meleset saat jam sibuk, hujan, atau antrean dapur panjang; batching rute masih manual. |
| Role | **Admin/Manajer Cabang** (KPI, CRUD pesanan & kurir, Auto-Assign, simulasi ETA, evaluasi MAE), **Kurir** (tugas aktif, update status `Diproses -> Diantar -> Tiba`), **Pelanggan** (buat pesanan simulasi & tracking ETA). |
| Fitur AI | Regresi (Linear Regression / Random Forest Regressor) dengan fitur `jarak_km`, `antrean_dapur`, `cuaca` (0=Cerah, 1=Hujan), `jam_sibuk` (0=Normal, 1=Jam Sibuk). Target: ETA (menit, dibulatkan). Label risiko: **Aman** jika ETA <= 35 menit, **Risiko Telat** jika > 35 menit. |
| Dataset & evaluasi | 200 baris riwayat pengiriman dummy, split 80% latih / 20% uji, metrik **MAE** (target < 4 menit). |
| Auto-Assign | Mengelompokkan maksimal 2–3 pesanan berstatus `Menunggu` pada zona yang sama ke satu kurir berstatus `Tersedia`. |
| Target KPI | MAE < 4 menit, tepat waktu 92% (dari 78%), rata-rata waktu kirim 29 menit (dari 38 menit). |
| Halaman target | 10 halaman (login/pilih role, dashboard admin, manajemen pesanan, panel AI & evaluasi, Auto-Assign, manajemen kurir, dashboard kurir, update pengantaran, pemesanan pelanggan, tracking pelanggan). |

> **Catatan penyimpangan dari PRD:** PRD asli menyebut SQLite, namun sesuai `AGENTS.md` dan arahan proyek, database yang digunakan adalah **PostgreSQL (Neon)** melalui environment variable `DATABASE_URL`.

## Tech Stack

- **Backend:** Python, FastAPI, Uvicorn
- **Database:** PostgreSQL (Neon) + SQLAlchemy 2.x + `psycopg2-binary`
- **AI (Fase 2):** scikit-learn, numpy, pandas, joblib
- **Keamanan password:** bcrypt
- **Frontend (Fase 4):** HTML + Tailwind CSS (CDN) + Chart.js

## Struktur Proyek

```text
project_domino_pizza/
├── app/
│   ├── __init__.py
│   ├── config.py        # Memuat .env & normalisasi DATABASE_URL ke driver psycopg2
│   ├── database.py      # Engine, SessionLocal, Base (naming convention), get_db()
│   ├── models.py        # ORM: users, couriers, delivery_batches, orders, historical_deliveries
│   ├── security.py      # hash_password() & verify_password() dengan bcrypt
│   └── main.py          # Aplikasi FastAPI: GET / dan GET /health
├── seed.py              # Seeder: 3 akun demo, 5 kurir, 4 batch, 200 riwayat, 12 pesanan
├── requirements.txt
├── .env.example         # Template koneksi database (aman untuk di-commit)
├── .env                 # Kredensial asli lokal (DIABAIKAN Git)
├── .gitignore
└── README.md
```

## Skema Database

| Tabel | Kolom utama | Relasi |
|---|---|---|
| `users` | `id` PK, `username` (unik), `password_hash`, `role` (`admin`/`kurir`/`pelanggan`), `nama_lengkap`, `created_at` | 1–1 opsional ke `couriers` |
| `couriers` | `id` PK, `user_id` FK (nullable, unik), `nama_kurir`, `status` (`Tersedia`/`Mengantar`), `total_antaran`, `created_at` | `user_id -> users.id` (SET NULL) |
| `delivery_batches` | `id` PK, `courier_id` FK, `zona`, `status_batch` (`Aktif`/`Selesai`), `waktu_dibuat` | `courier_id -> couriers.id` |
| `orders` | `id` PK, `customer_name`, `menu_summary`, `zona`, `jarak_km`, `cuaca`, `jam_sibuk`, `antrean_dapur`, `predicted_eta`, `risk_label` (`Aman`/`Risiko Telat`), `status` (`Menunggu`/`Diproses`/`Diantar`/`Tiba`), `batch_id` FK (nullable), `created_at` | `batch_id -> delivery_batches.id` (SET NULL) |
| `historical_deliveries` | `id` PK, `jarak_km`, `antrean_dapur`, `cuaca`, `jam_sibuk`, `waktu_aktual_menit` | — |

Seluruh kolom biner `cuaca` dan `jam_sibuk` dibatasi `CHECK IN (0, 1)`, `jarak_km > 0`, dan nilai antrean/ETA tidak negatif. Enum disimpan sebagai tipe enum native PostgreSQL.

## Persiapan & Menjalankan

Prasyarat: Python 3.10+ (disarankan 3.11/3.12) dan database PostgreSQL/Neon yang aktif.

1. **Buat virtual environment & instal dependensi**

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. **Isi kredensial database**

   File `.env` sudah tersedia secara lokal (dan diabaikan Git) dengan nilai placeholder. Ganti `DATABASE_URL` dengan connection string Neon Anda:

   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@ep-xxxxxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

   Connection string dengan awalan `postgres://` maupun `postgresql://` otomatis dinormalisasi ke driver `psycopg2`. Jika password mengandung karakter khusus (`@`, `#`, `/`, `:`), URL-encode terlebih dahulu.

3. **Jalankan seeder**

   ```powershell
   python seed.py
   ```

   > **PERINGATAN:** `seed.py` menjalankan `drop_all` + `create_all`, sehingga seluruh tabel dihapus lalu dibuat ulang. Jalankan hanya untuk lingkungan pengembangan/demo.

4. **Jalankan aplikasi**

   ```powershell
   uvicorn app.main:app --reload
   ```

   - `GET http://127.0.0.1:8000/` — info layanan
   - `GET http://127.0.0.1:8000/health` — cek koneksi database (`200` jika terhubung, `503` jika gagal)
   - `GET http://127.0.0.1:8000/docs` — dokumentasi interaktif Swagger UI

## Akun Demo

| Role | Username | Password | Nama lengkap |
|---|---|---|---|
| Admin | `admin` | `admin123` | Admin Cabang |
| Kurir | `kurir` | `kurir123` | Budi Santoso (tertaut ke kurir #1) |
| Pelanggan | `pelanggan` | `pelanggan123` | Rina Wijaya |

Password disimpan sebagai hash bcrypt di kolom `users.password_hash`. Kredensial di atas hanya untuk demonstrasi.

## Data Hasil Seeding

- **3 akun demo**, **5 kurir** (3 `Mengantar`, 2 `Tersedia`; total antaran 73–184).
- **200 baris `historical_deliveries`** deterministik (seed RNG 42): jarak 1,0–9,5 km, antrean dapur 0–24, ~30% hujan, ~35% jam sibuk, waktu aktual 18–66 menit (rata-rata ±38,6 menit — mendekati baseline PRD 38 menit).
- **4 batch pengantaran:** 3 `Aktif` (zona Utara, Timur, Pusat; masing-masing 2–3 pesanan) dan 1 `Selesai` (zona Selatan).
- **12 pesanan aktif** yang tersebar di 5 zona (Utara 3, Selatan 2, Timur 2, Barat 1, Pusat 4):
  - Status: `Menunggu` 4 (belum punya batch, siap di-Auto-Assign), `Diproses` 3, `Diantar` 3, `Tiba` 2.
  - Label risiko: `Aman` 6, `Risiko Telat` 6.

> Nilai `predicted_eta` dan `risk_label` pada data seed dihitung dengan heuristik placeholder di `seed.py` (selaras dengan pola data historis). Pada Fase 2, prediksi pesanan baru akan menggunakan model regresi scikit-learn yang benar-benar dilatih dari `historical_deliveries`.

## Keamanan & Integritas Data

- `.env` masuk `.gitignore`; hanya `.env.example` berisi placeholder yang boleh di-commit.
- Tidak ada kredensial asli yang ditulis di kode maupun dokumentasi.
- Semua nama pelanggan, nomor, dan alamat adalah data dummy.

## Rencana Fase Berikutnya

- **Fase 2 — Modul AI:** pelatihan model regresi, penyimpanan model, endpoint prediksi ETA, dan evaluasi MAE.
- **Fase 3 — Logika Bisnis & Auto-Assign:** CRUD pesanan/kurir, batching maksimal 3 pesanan sezona ke kurir `Tersedia`, pembaruan status pengiriman.
- **Fase 4 — Antarmuka:** 10 halaman sesuai Bagian 8 PRD dengan Tailwind CSS dan Chart.js.
- **Fase 5 — Pengujian & Dokumentasi:** uji black-box, log proses, dan repositori Git yang rapi.
