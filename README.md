# Domino's Smart Delivery ETA & Route Helper

Sistem informasi manajemen pengiriman berbasis web untuk cabang operasional lokal Domino's Pizza, dilengkapi prediksi ETA berbasis machine learning (scikit-learn) dan pengelompokan rute kurir (Auto-Assign & Batching).

Repo ini saat ini berada pada **Fase 2 — Modul AI**: fondasi proyek, koneksi PostgreSQL (Neon), skema database, seeder data dummy, dan modul prediksi ETA berbasis `RandomForestRegressor` dengan evaluasi MAE. Logika bisnis (Auto-Assign) dan antarmuka dikembangkan pada fase berikutnya.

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
- **AI:** scikit-learn (`RandomForestRegressor`), numpy, pandas, joblib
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
│   ├── main.py          # Aplikasi FastAPI: GET /, GET /health, include router AI
│   ├── ml/
│   │   ├── __init__.py  # Ekspor fungsi modul AI
│   │   └── eta.py       # RandomForestRegressor: load data, train, evaluasi MAE, prediksi
│   ├── routers/
│   │   ├── __init__.py
│   │   └── ai.py        # Endpoint /api/ai/predict, /api/ai/evaluate, /api/ai/train
│   └── schemas/
│       ├── __init__.py
│       └── ai.py        # Skema request/response Pydantic modul AI
├── models/              # Artefak model hasil pelatihan (DIABAIKAN Git)
│   ├── eta_random_forest.joblib
│   └── eta_metrics.json
├── seed.py              # Seeder: 3 akun demo, 5 kurir, 4 batch, 200 riwayat, 12 pesanan
├── train_model.py       # Skrip pelatihan model AI + simpan model & metrik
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

4. **Latih model AI (opsional, disarankan)**

   ```powershell
   python train_model.py
   ```

   Model dan metrik akan disimpan ke `models/`. Jika artefak belum ada, endpoint AI otomatis melatih model dari tabel `historical_deliveries` saat pertama kali dipanggil.

5. **Jalankan aplikasi**

   ```powershell
   uvicorn app.main:app --reload
   ```

   - `GET http://127.0.0.1:8000/` — info layanan
   - `GET http://127.0.0.1:8000/health` — cek koneksi database (`200` jika terhubung, `503` jika gagal)
   - `POST http://127.0.0.1:8000/api/ai/predict` — prediksi ETA & label risiko
   - `GET http://127.0.0.1:8000/api/ai/evaluate` — metrik evaluasi model (MAE pada data uji)
   - `POST http://127.0.0.1:8000/api/ai/train` — latih ulang model dari data historis
   - `GET http://127.0.0.1:8000/docs` — dokumentasi interaktif Swagger UI

## Modul AI Prediksi ETA

Implementasi berada di `app/ml/eta.py` dan menggunakan `RandomForestRegressor` dari scikit-learn.

| Komponen | Detail |
|---|---|
| Sumber data latih | Langsung dari tabel `historical_deliveries` (PostgreSQL/Neon), terurut `id` |
| Fitur input | `jarak_km`, `antrean_dapur`, `cuaca` (0=Cerah, 1=Hujan), `jam_sibuk` (0=Normal, 1=Jam Sibuk) |
| Target | `waktu_aktual_menit` |
| Split data | 80% latih (160 baris) / 20% uji (40 baris), `random_state=42` |
| Model | `RandomForestRegressor(n_estimators=300, random_state=42, n_jobs=-1)` |
| Output prediksi | `predicted_eta` (menit, dibulatkan ke bilangan bulat) dan `risk_label` (`Aman` jika <= 35 menit, `Risiko Telat` jika > 35 menit) |
| Artefak | `models/eta_random_forest.joblib` dan `models/eta_metrics.json` (diabaikan Git) |

**Hasil evaluasi pada data uji (Neon, 200 baris):**

| Metrik | Nilai |
|---|---:|
| MAE | **2,5520 menit** (target PRD < 4 menit) |
| RMSE | 3,0540 menit |
| R² | 0,9101 |
| Feature importance | `jarak_km` 0,4967; `antrean_dapur` 0,3881; `cuaca` 0,0563; `jam_sibuk` 0,0590 |

**Fungsi Python utama** (dapat diimpor dari `app.ml`):

```python
from app.ml import predict_eta, train_eta_model, evaluate_eta_model, classify_risk

# Prediksi ETA + label risiko (model otomatis dilatih jika artefak belum ada)
hasil = predict_eta(jarak_km=4.2, antrean_dapur=8, cuaca=1, jam_sibuk=1)
# EtaPrediction(predicted_eta=38, risk_label=<RiskLabel.RISIKO_TELAT: 'Risiko Telat'>)
```

**Contoh pemakaian endpoint:**

```powershell
# Prediksi ETA
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/ai/predict `
  -ContentType "application/json" `
  -Body '{"jarak_km": 4.2, "antrean_dapur": 8, "cuaca": 1, "jam_sibuk": 1}'
# -> predicted_eta: 38, risk_label: "Risiko Telat"

# Evaluasi model (MAE pada data uji)
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/ai/evaluate

# Paksa latih ulang lalu evaluasi
Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/ai/evaluate?retrain=true"
```

Contoh respons `GET /api/ai/evaluate`:

```json
{
  "model_type": "RandomForestRegressor",
  "mae": 2.552,
  "rmse": 3.054,
  "r2": 0.9101,
  "n_total": 200,
  "n_train": 160,
  "n_test": 40,
  "test_size": 0.2,
  "random_state": 42,
  "features": ["jarak_km", "antrean_dapur", "cuaca", "jam_sibuk"],
  "target": "waktu_aktual_menit",
  "eta_threshold_menit": 35,
  "feature_importances": {"jarak_km": 0.4967, "antrean_dapur": 0.3881, "cuaca": 0.0563, "jam_sibuk": 0.059},
  "model_params": {"n_estimators": 300, "max_depth": null, "min_samples_leaf": 1, "max_features": 1.0, "random_state": 42, "n_jobs": -1},
  "data_source": "historical_deliveries",
  "trained_at": "2026-12-22T18:05:29.527064Z"
}
```

> `GET /api/ai/evaluate` mengembalikan metrik tersimpan bila model sudah ada. Gunakan `?retrain=true` atau `POST /api/ai/train` setelah data historis berubah agar model dan metrik diperbarui. Input tidak valid (jarak <= 0, antrean < 0, cuaca/jam_sibuk bukan 0/1) ditolak dengan HTTP `422`.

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

> Nilai `predicted_eta` dan `risk_label` pada 12 pesanan seed dihitung dengan heuristik placeholder di `seed.py` agar data awal konsisten. Prediksi untuk pesanan baru wajib menggunakan modul AI (`predict_eta` / `POST /api/ai/predict`) yang telah tersedia.

## Keamanan & Integritas Data

- `.env` masuk `.gitignore`; hanya `.env.example` berisi placeholder yang boleh di-commit.
- Tidak ada kredensial asli yang ditulis di kode maupun dokumentasi.
- Semua nama pelanggan, nomor, dan alamat adalah data dummy.

## Rencana Fase Berikutnya

- ~~**Fase 2 — Modul AI:** pelatihan model regresi, penyimpanan model, endpoint prediksi ETA, dan evaluasi MAE.~~ (selesai)
- **Fase 3 — Logika Bisnis & Auto-Assign:** CRUD pesanan/kurir, batching maksimal 3 pesanan sezona ke kurir `Tersedia`, pembaruan status pengiriman, dan integrasi prediksi ETA ke pesanan baru.
- **Fase 4 — Antarmuka:** 10 halaman sesuai Bagian 8 PRD dengan Tailwind CSS dan Chart.js.
- **Fase 5 — Pengujian & Dokumentasi:** uji black-box, log proses, dan repositori Git yang rapi.
