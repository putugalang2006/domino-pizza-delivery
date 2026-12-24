# Domino's Smart Delivery ETA & Route Helper

## Deskripsi Aplikasi

Sistem informasi manajemen pengiriman berbasis web untuk cabang operasional lokal Domino's Pizza, dilengkapi prediksi ETA berbasis machine learning (scikit-learn) dan pengelompokan rute kurir (Auto-Assign & Batching).

Repo ini saat ini berada pada **Fase 6 — Audit, Pengujian & Dokumentasi**: fondasi proyek, koneksi PostgreSQL (Neon), skema database, seeder data dummy, modul prediksi ETA berbasis `RandomForestRegressor` dengan evaluasi MAE, REST API berbasis role (Admin, Kurir, Pelanggan) dengan CRUD pesanan & kurir, Auto-Assign & batching, pembaruan status pengantaran, serta pemesanan dan tracking pelanggan — dilengkapi **10 halaman frontend** (HTML + Tailwind CSS CDN + Chart.js) yang dilayani langsung oleh FastAPI. Seluruh alur operasional Admin, Kurir, dan Pelanggan tersedia di web, termasuk dashboard kurir, detail pengantaran, pemesanan pelanggan, dan pelacakan pesanan ala Domino's Tracker. Audit keamanan repositori serta pengujian alur utama API dan browser telah dilakukan.

## Ringkasan Kebutuhan dari PRD

| Aspek | Kebutuhan |
|---|---|
| Masalah | ETA statis meleset saat jam sibuk, hujan, atau antrean dapur panjang; batching rute masih manual. |
| Role | **Admin/Manajer Cabang** (KPI, CRUD pesanan & kurir, Auto-Assign, simulasi ETA, evaluasi MAE), **Kurir** (tugas aktif, update status `Menunggu -> Diproses -> Diantar -> Tiba`), **Pelanggan** (buat pesanan simulasi & tracking ETA). |
| Fitur AI | Regresi (Linear Regression / Random Forest Regressor) dengan fitur `jarak_km`, `antrean_dapur`, `cuaca` (0=Cerah, 1=Hujan), `jam_sibuk` (0=Normal, 1=Jam Sibuk). Target: ETA (menit, dibulatkan). Label risiko: **Aman** jika ETA <= 35 menit, **Risiko Telat** jika > 35 menit. |
| Dataset & evaluasi | 200 baris riwayat pengiriman dummy, split 80% latih / 20% uji, metrik **MAE** (target < 4 menit). |
| Auto-Assign | Mengelompokkan maksimal 2–3 pesanan berstatus `Menunggu` pada zona yang sama ke satu kurir berstatus `Tersedia`. |
| Target KPI | MAE < 4 menit, tepat waktu 92% (dari 78%), rata-rata waktu kirim 29 menit (dari 38 menit). |
| Halaman target | 10 halaman (login/pilih role, dashboard admin, manajemen pesanan, panel AI & evaluasi, Auto-Assign, manajemen kurir, dashboard kurir, update pengantaran, pemesanan pelanggan, tracking pelanggan). |

> **Catatan penyimpangan dari PRD:** PRD asli menyebut SQLite, namun sesuai `AGENTS.md` dan arahan proyek, database yang digunakan adalah **PostgreSQL (Neon)** melalui environment variable `DATABASE_URL`.

## Teknologi yang Digunakan

- **Backend:** Python, FastAPI, Uvicorn
- **Database:** PostgreSQL (Neon) + SQLAlchemy 2.x + `psycopg2-binary`
- **AI:** scikit-learn (`RandomForestRegressor`), numpy, pandas, joblib
- **Keamanan:** bcrypt untuk hash password; token sesi acak (`secrets.token_urlsafe(32)`) dengan role-based access control (tanpa API key/secret yang di-hardcode)
- **Frontend (Fase 5):** HTML + Tailwind CSS (CDN) + Chart.js

## Struktur Proyek

```text
project_domino_pizza/
├── app/
│   ├── __init__.py
│   ├── config.py        # Memuat .env & normalisasi DATABASE_URL ke driver psycopg2
│   ├── database.py      # Engine, SessionLocal, Base (naming convention), get_db()
│   ├── models.py        # ORM: users, user_sessions, couriers, delivery_batches, orders, historical_deliveries
│   ├── security.py      # hash_password() & verify_password() dengan bcrypt
│   ├── auth.py          # Token sesi acak, hashing token, dependency RBAC (require_admin/kurir/pelanggan)
│   ├── main.py          # Aplikasi FastAPI: route halaman frontend, mount /assets, GET /, GET /health
│   ├── ml/
│   │   ├── __init__.py  # Ekspor fungsi modul AI
│   │   └── eta.py       # RandomForestRegressor: load data, train, evaluasi MAE, prediksi
│   ├── routers/
│   │   ├── __init__.py
│   │   ├── auth.py      # /api/auth/login, /me, /logout
│   │   ├── admin.py     # CRUD /api/admin/orders & /couriers, /auto-assign, /batches
│   │   ├── kurir.py     # /api/kurir/deliveries, /batches/{id}, /orders/{id}/status
│   │   ├── pelanggan.py # /api/pelanggan/orders & /orders/{id}/tracking
│   │   └── ai.py        # Endpoint /api/ai/predict, /evaluate, /train (khusus admin)
│   ├── services/
│   │   ├── __init__.py
│   │   ├── serializers.py # Serialisasi ORM -> skema respons (order, batch, courier, tracking)
│   │   ├── orders.py    # Eager loading, sinkronisasi status batch/kurir, prediksi ETA, deteksi jam sibuk
│   │   └── auto_assign.py # Algoritma Auto-Assign & batching maksimal 3 pesanan se-zona
│   └── schemas/
│       ├── __init__.py
│       ├── auth.py      # Skema login, user, token
│       ├── orders.py    # Skema pesanan, tracking, order pelanggan
│       ├── couriers.py  # Skema CRUD kurir
│       ├── delivery.py  # Skema batch, Auto-Assign, update status kurir
│       └── ai.py        # Skema request/response Pydantic modul AI
├── frontend/            # Antarmuka web Fase 5 (dilayani FastAPI di origin yang sama)
│   ├── login.html       # Halaman login + pilihan role Admin/Kurir/Pelanggan
│   ├── admin/
│   │   ├── dashboard.html     # Dashboard Admin: KPI, grafik pesanan per jam, status kurir
│   │   ├── orders.html        # Manajemen Pesanan: tabel + tambah/edit/hapus
│   │   ├── ai.html            # Panel AI: simulasi ETA + evaluasi model (MAE)
│   │   ├── auto-assign.html   # Auto-Assign & pengelompokan rute kurir
│   │   └── couriers.html      # Manajemen Kurir: CRUD + beban kerja
│   ├── kurir/
│   │   ├── dashboard.html     # Dashboard Kurir: ringkasan tugas + batch aktif
│   │   └── delivery.html      # Detail Pengantaran: update status berurutan
│   ├── pelanggan/
│   │   ├── order.html         # Pemesanan Baru: menu, zona/jarak, cuaca, total
│   │   └── dashboard.html     # Pelacakan Pesanan: Domino's Tracker, ETA AI, risiko
│   └── assets/
│       ├── css/app.css        # Design system Domino's + komponen tracker, menu, pilihan
│       └── js/
│           ├── tailwind-config.js
│           ├── app.js         # Shell role-aware, API client, modal, toast, formatter
│           ├── login.js
│           ├── dashboard.js  orders.js  ai.js  auto-assign.js  couriers.js
│           └── kurir-dashboard.js  kurir-delivery.js  pelanggan-order.js  pelanggan-dashboard.js
├── models/              # Artefak model hasil pelatihan (DIABAIKAN Git)
│   ├── eta_random_forest.joblib
│   └── eta_metrics.json
├── seed.py              # Seeder: 3 akun demo, 5 kurir, 4 batch, 200 riwayat, 12 pesanan
├── train_model.py       # Skrip pelatihan model AI + simpan model & metrik
├── requirements.txt
├── .env.example         # Template koneksi database (aman untuk di-commit)
├── .env                 # Dibuat lokal dari .env.example (DIABAIKAN Git, tidak ikut repo)
├── .gitignore
└── README.md
```

## Skema Database

| Tabel | Kolom utama | Relasi |
|---|---|---|
| `users` | `id` PK, `username` (unik), `password_hash`, `role` (`admin`/`kurir`/`pelanggan`), `nama_lengkap`, `created_at` | 1–1 opsional ke `couriers`; 1–N ke `user_sessions` |
| `user_sessions` | `id` PK, `user_id` FK, `token_hash` (SHA-256, unik, terindeks), `expires_at`, `created_at` | `user_id -> users.id` (CASCADE) |
| `couriers` | `id` PK, `user_id` FK (nullable, unik), `nama_kurir`, `status` (`Tersedia`/`Mengantar`), `total_antaran`, `created_at` | `user_id -> users.id` (SET NULL) |
| `delivery_batches` | `id` PK, `courier_id` FK, `zona`, `status_batch` (`Aktif`/`Selesai`), `waktu_dibuat` | `courier_id -> couriers.id` (RESTRICT) |
| `orders` | `id` PK, `customer_name`, `menu_summary`, `zona`, `jarak_km`, `cuaca`, `jam_sibuk`, `antrean_dapur`, `predicted_eta`, `risk_label` (`Aman`/`Risiko Telat`), `status` (`Menunggu`/`Diproses`/`Diantar`/`Tiba`), `batch_id` FK (nullable), `created_at` | `batch_id -> delivery_batches.id` (SET NULL) |
| `historical_deliveries` | `id` PK, `jarak_km`, `antrean_dapur`, `cuaca`, `jam_sibuk`, `waktu_aktual_menit` | — |

Seluruh kolom biner `cuaca` dan `jam_sibuk` dibatasi `CHECK IN (0, 1)`, `jarak_km > 0`, dan nilai antrean/ETA tidak negatif. Enum disimpan sebagai tipe enum native PostgreSQL.

> **Pembaruan skema dari Fase 1/2:** tabel `user_sessions` adalah tabel baru di Fase 3. Jika database sudah berisi data lama dan Anda tidak ingin menjalankan ulang `seed.py` (yang bersifat destruktif), buat tabel yang belum ada dengan:
>
> ```powershell
> .\.venv\Scripts\python.exe -c "from app.database import Base, engine; import app.models; Base.metadata.create_all(bind=engine)"
> ```
>
> Perintah ini hanya menambahkan tabel yang belum ada tanpa menghapus data. Untuk instalasi baru, cukup jalankan `seed.py`.

## Instalasi & Cara Menjalankan Lokal

Prasyarat: Python 3.10+ (disarankan 3.11/3.12), Git, dan database PostgreSQL/Neon yang aktif.

**Clone repositori (jika belum):**

```powershell
git clone <URL_REPO_ANDA> project_domino_pizza
cd project_domino_pizza
```

Setelah berada di root proyek, jalankan langkah-langkah berikut.

1. **Buat virtual environment & instal dependensi**

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. **Siapkan database Neon & file `.env`**

   Repo **tidak menyertakan file `.env`**. File yang tersedia hanya `.env.example` berisi placeholder yang aman untuk di-commit. Langkah setup:

   1. Buat project di [Neon Console](https://console.neon.tech), lalu salin **connection string** dari menu **Dashboard → Connect**.
   2. Salin template environment ke file lokal:

      ```powershell
      Copy-Item .env.example .env
      ```

      macOS/Linux:

      ```bash
      cp .env.example .env
      ```

   3. Buka `.env` dan ganti `DATABASE_URL` dengan connection string Neon Anda. Formatnya:

      ```env
      DATABASE_URL=postgresql://USER:PASSWORD@ep-xxxxxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
      ```

   4. Pastikan `.env` **tidak pernah** di-commit. File ini sudah masuk `.gitignore`; `.env.example` tetap dilacak sebagai template.

   Connection string dengan awalan `postgres://` maupun `postgresql://` otomatis dinormalisasi ke driver `psycopg2`. Jika password mengandung karakter khusus (`@`, `#`, `/`, `:`), URL-encode terlebih dahulu. Untuk PostgreSQL lokal, formatnya dapat berupa `postgresql://postgres:password@127.0.0.1:5432/domino_pizza`.

3. **Jalankan seeder**

   ```powershell
   python seed.py
   ```

   > **PERINGATAN:** `seed.py` menjalankan `drop_all` + `create_all`, sehingga seluruh tabel (termasuk `user_sessions`) dihapus lalu dibuat ulang. Jalankan hanya untuk lingkungan pengembangan/demo.

4. **Latih model AI (opsional, disarankan)**

   ```powershell
   python train_model.py
   ```

   Model dan metrik akan disimpan ke `models/`. Jika artefak belum ada, endpoint AI otomatis melatih model dari tabel `historical_deliveries` saat pertama kali dipanggil.

5. **Jalankan aplikasi**

   ```powershell
   uvicorn app.main:app --reload
   ```

   - `GET http://127.0.0.1:8000/login` — halaman login aplikasi web (pilihan role Admin, Kurir, Pelanggan)
   - `GET http://127.0.0.1:8000/admin/dashboard` — Dashboard Admin (halaman admin lain: `/admin/orders`, `/admin/ai`, `/admin/auto-assign`, `/admin/couriers`)
   - `GET http://127.0.0.1:8000/kurir/dashboard` — Dashboard Kurir; detail pengantaran di `/kurir/delivery?batch=<id>` (`/kurir` diarahkan ke dashboard)
   - `GET http://127.0.0.1:8000/pelanggan/dashboard` — Pelacakan Pesanan Pelanggan; pemesanan baru di `/pelanggan/order` (`/pelanggan` diarahkan ke dashboard)
   - `GET http://127.0.0.1:8000/` — info layanan (JSON); browser yang meminta HTML diarahkan ke `/login`
   - `GET http://127.0.0.1:8000/health` — cek koneksi database (`200` jika terhubung, `503` jika gagal)
   - `GET http://127.0.0.1:8000/docs` — dokumentasi interaktif Swagger UI (klik **Authorize** dan masukkan access token)
   - Aset frontend dilayani dari `/assets` (CSS & JavaScript) sehingga tidak memerlukan server terpisah maupun konfigurasi CORS.
   - Jika port `8000` sudah digunakan, jalankan dengan `--port 8010` lalu sesuaikan URL.

6. **Verifikasi cepat**

   - Buka `http://127.0.0.1:8000/login` dan masuk memakai salah satu akun demo di bawah.
   - Cek kesehatan layanan: `Invoke-RestMethod http://127.0.0.1:8000/health` → `status: ok`, `database: terhubung`.
   - Sebagai admin, buka `Panel AI` atau panggil `GET /api/ai/evaluate` untuk memastikan model mengembalikan **MAE 2,5520 menit**.
   - Hentikan server dengan `Ctrl+C` jika pengujian selesai.

## Deployment ke Vercel

Repo ini sudah menyertakan entrypoint `main.py` untuk framework FastAPI Vercel, konfigurasi `vercel.json`, dan `.python-version` (Python 3.12).

1. Impor repo GitHub ke Vercel (framework preset **FastAPI** terdeteksi otomatis dari `requirements.txt`).
2. Buka **Project Settings → Environment Variables**, lalu tambahkan `DATABASE_URL` berisi connection string PostgreSQL (Neon) untuk environment **Production**, **Preview**, dan **Development**. Nama `POSTGRES_URL` / `NEON_DATABASE_URL` juga didukung sebagai fallback. Jangan pernah menaruh kredensial di file yang di-commit.
3. Jika database masih kosong, jalankan `python seed.py` dari komputer lokal yang mengarah ke database Neon tersebut sebelum memakai aplikasi di Vercel.
4. Redeploy. Cek `https://<domain-vercel>/health`: status `200` berarti aplikasi dan database terhubung; status `503` dengan pesan `belum dikonfigurasi` berarti environment variable database belum diatur.
5. Di Vercel filesystem proyek bersifat read-only. Artefak model AI otomatis disimpan ke `/tmp/models` (bukan `models/`), dan bila penulisan disk gagal karena `OSError`, model tetap dipakai dari memori sehingga pembuatan pesanan/prediksi ETA tidak gagal.

## Daftar 10 Halaman Antarmuka Web (Fase 5)

Frontend terdiri dari **10 halaman** yang dibangun dengan **HTML + Tailwind CSS (CDN) + Chart.js (CDN)** dalam tema merah, biru, dan putih Domino's, serta terintegrasi langsung dengan REST API pada origin yang sama.

| Halaman | URL | Fitur utama |
|---|---|---|
| Login | `/login` | Pilihan role Admin / Kurir / Pelanggan, kredensial demo terisi otomatis, tampilkan/sembunyikan password, validasi kesesuaian role akun, dan redirect langsung ke dashboard role masing-masing. |
| Dashboard Admin | `/admin/dashboard` | 4 kartu KPI (total pesanan, dalam pengantaran, kurir tersedia, risiko telat), grafik batang **Pesanan per Jam (WIB)** dan doughnut **Status Kurir** (Chart.js), tabel 5 pesanan terbaru, ringkasan batch aktif. |
| Manajemen Pesanan | `/admin/orders` | Tabel pesanan dengan pencarian, filter zona & status, paginasi; tambah/edit/hapus pesanan melalui modal; sinkronisasi zona dengan batch dan validasi status/batch. |
| Panel AI Prediksi ETA & Evaluasi Model | `/admin/ai` | Simulasi ETA (jarak, antrean dapur, cuaca, jam sibuk) dengan preset dan meter ambang risiko 35 menit; metrik evaluasi **MAE**, RMSE, R², detail model, grafik feature importance, dan tombol **Latih Ulang Model**. |
| Auto-Assign & Pengelompokan Rute Kurir | `/admin/auto-assign` | Tombol **Jalankan Auto-Assign**, ringkasan hasil, antrean pesanan `Menunggu` (FIFO), kurir `Tersedia` sesuai urutan beban, dan kartu batch dengan filter Semua/Aktif/Selesai. |
| Manajemen Kurir | `/admin/couriers` | Kartu kurir dengan beban pesanan aktif indikatif, pencarian & filter status, tambah kurir (opsional akun login), edit, dan hapus dengan penanganan konflik (`409`). |
| Dashboard Kurir | `/kurir/dashboard` | Ringkasan kurir (status, batch aktif, pesanan aktif, total antaran), kartu batch aktif milik kurir yang login, progres tiap batch, dan tautan langsung ke detail pengantaran. |
| Detail Pengantaran Kurir | `/kurir/delivery?batch=<id>&order=<id>` | Detail batch dan pesanan (mini tracker, ETA, risiko, zona/jarak/cuaca), tombol update status berurutan `Proses Pesanan -> Mulai Antar -> Tandai Tiba` dengan dialog konfirmasi, penanda selesai batch, serta penanganan konflik `409` dengan memuat ulang data. |
| Pemesanan Baru Pelanggan | `/pelanggan/order` | Katalog menu dengan stepper jumlah, pilihan zona (jarak otomatis, bisa diubah manual), pilihan cuaca, ringkasan item dan total Rupiah, validasi, lalu redirect ke halaman pelacakan dengan ETA AI. |
| Pelacakan Pesanan Pelanggan | `/pelanggan/dashboard?order=<id>` | Daftar pesanan milik pelanggan, **Domino's Tracker** 4 tahap, prediksi ETA AI, badge **Aman / Risiko Telat**, detail pesanan dan kurir, banner pesanan tiba, muat ulang manual, dan auto-refresh 30 detik. |

Perilaku autentikasi frontend:

- Token disimpan di `localStorage` (`domino_access_token`) dan setiap halaman terproteksi memverifikasi sesi melalui `GET /api/auth/me`.
- Setiap role memiliki shell dan menu sendiri: Admin (`/admin/*`), Kurir (`/kurir/dashboard`, `/kurir/delivery`), dan Pelanggan (`/pelanggan/dashboard`, `/pelanggan/order`).
- Setelah login berhasil, **Kurir** langsung diarahkan ke `/kurir/dashboard` dan **Pelanggan** ke `/pelanggan/dashboard` (tanpa pemberitahuan portal perantara). Jika ada parameter `next` yang aman dan sesuai role, pengguna dikembalikan ke halaman tujuan tersebut (termasuk query string).
- Sesi tidak ada/kedaluwarsa (`401`) diarahkan ke `/login?expired=1&next=...`; token dengan role tidak sesuai yang membuka halaman role lain dibersihkan dan diarahkan ke `/login?forbidden=1` dengan peringatan umum.
- Login dengan role yang tidak sesuai akan mencabut token dan menampilkan peringatan; halaman login juga memulihkan sesi tersimpan dan mengarahkan ke dashboard role.

## Autentikasi & Otorisasi

Login sederhana berbasis role tanpa API key atau secret yang di-hardcode:

1. Klien mengirim `username` + `password` ke `POST /api/auth/login`.
2. Server memverifikasi password terhadap hash bcrypt di tabel `users`.
3. Server membuat token acak 256-bit dengan `secrets.token_urlsafe(32)` dan menyimpan **hanya hash SHA-256**-nya di tabel `user_sessions` (token mentah tidak pernah disimpan di database).
4. Klien mengirim token pada setiap request berikutnya melalui header `Authorization: Bearer <token>`.
5. Token berlaku **12 jam**. Logout menghapus sesi terkait sehingga token langsung tidak berlaku. Sesi kedaluwarsa ditolak dengan HTTP `401` dan dibersihkan otomatis.

| Role | Username demo | Password demo | Akses |
|---|---|---|---|
| `admin` | `admin` | `admin123` | `/api/admin/*` dan `/api/ai/*` |
| `kurir` | `kurir` | `kurir123` | `/api/kurir/*` (tertaut ke data kurir #1, Budi Santoso) |
| `pelanggan` | `pelanggan` | `pelanggan123` | `/api/pelanggan/*` (Rina Wijaya) |

- Tanpa token / token tidak valid / kedaluwarsa → HTTP `401`.
- Token valid tetapi role tidak sesuai → HTTP `403`.
- Endpoint `/api/auth/me` dan `/api/auth/logout` dapat diakses semua role yang sudah login.
- Role ditentukan dari akun di database (tidak dapat dipilih bebas dari body request).

## Daftar Endpoint API

### Info & Autentikasi

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| `GET` | `/` | Publik | Info layanan & versi |
| `GET` | `/health` | Publik | Cek koneksi database |
| `POST` | `/api/auth/login` | Publik | Login, kembalikan `access_token`, `expires_at`, dan profil `user` |
| `GET` | `/api/auth/me` | Semua role | Profil pengguna yang sedang login |
| `POST` | `/api/auth/logout` | Semua role | Cabut token sesi saat ini |

### Admin

| Method | Path | Keterangan |
|---|---|---|
| `GET` | `/api/admin/orders` | Daftar seluruh pesanan; filter opsional `?status=`, `?zona=`, `?batch_id=` |
| `POST` | `/api/admin/orders` | Buat pesanan baru (`201`); ETA & label risiko dihitung otomatis oleh AI |
| `GET` | `/api/admin/orders/{order_id}` | Detail pesanan |
| `PATCH` / `PUT` | `/api/admin/orders/{order_id}` | Perbarui pesanan (partial update); recompute ETA bila fitur AI berubah |
| `DELETE` | `/api/admin/orders/{order_id}` | Hapus pesanan; batch terkait disinkronkan ulang |
| `GET` | `/api/admin/couriers` | Daftar seluruh kurir + beban aktif; filter opsional `?status=` |
| `POST` | `/api/admin/couriers` | Tambah kurir (`201`); opsional `username` + `password` untuk sekaligus membuat akun login kurir |
| `GET` | `/api/admin/couriers/{courier_id}` | Detail kurir |
| `PATCH` / `PUT` | `/api/admin/couriers/{courier_id}` | Perbarui nama/status/total antaran kurir |
| `DELETE` | `/api/admin/couriers/{courier_id}` | Hapus kurir yang belum memiliki riwayat batch |
| `POST` | `/api/admin/auto-assign` | Kelompokkan pesanan `Menunggu` se-zona (maks. 3) ke kurir `Tersedia` |
| `GET` | `/api/admin/batches` | Daftar batch pengantaran; filter opsional `?status_batch=`, `?courier_id=` |
| `GET` | `/api/admin/batches/{batch_id}` | Detail batch beserta daftar pesanannya |

### Kurir

| Method | Path | Keterangan |
|---|---|---|
| `GET` | `/api/kurir/deliveries` | Data kurir + daftar batch `Aktif` (urut zona) + total pesanan aktif |
| `GET` | `/api/kurir/batches/{batch_id}` | Detail batch milik kurir yang login (`403` jika batch kurir lain) |
| `PATCH` / `PUT` | `/api/kurir/orders/{order_id}/status` | Update status berurutan `Menunggu -> Diproses -> Diantar -> Tiba` |

### Pelanggan

| Method | Path | Keterangan |
|---|---|---|
| `POST` | `/api/pelanggan/orders` | Buat pesanan baru (`201`) dengan ETA & risiko dari AI |
| `GET` | `/api/pelanggan/orders` | Daftar pesanan milik pelanggan yang login (terbaru dulu) |
| `GET` | `/api/pelanggan/orders/{order_id}/tracking` | Tracking pesanan: status, ETA, risiko, kurir, dan progres 4 tahap |
| `GET` | `/api/pelanggan/orders/{order_id}` | Alias untuk tracking pesanan |

### Modul AI (khusus Admin)

| Method | Path | Keterangan |
|---|---|---|
| `POST` | `/api/ai/predict` | Prediksi ETA & label risiko dari fitur input |
| `GET` | `/api/ai/evaluate` | Metrik evaluasi model, terutama MAE; `?retrain=true` untuk latih ulang |
| `POST` | `/api/ai/train` | Latih ulang model dari tabel `historical_deliveries` |

## Alur Bisnis & Aturan Validasi

### Auto-Assign (`POST /api/admin/auto-assign`)

1. Ambil pesanan berstatus `Menunggu` yang **belum memiliki batch** (`batch_id IS NULL`), urut FIFO (`created_at`, `id`).
2. Kelompokkan per zona; setiap kelompok dipecah menjadi batch berisi maksimal **3 pesanan**.
3. Batch kandidat diurutkan berdasarkan pesanan tertua di dalamnya.
4. Ambil kurir berstatus `Tersedia`, urut berdasarkan `total_antaran` terkecil lalu `id` terkecil (beban paling ringan).
5. Setiap batch yang dibuat dicatat di `delivery_batches` (`status_batch = Aktif`), pesanan ditautkan ke batch (status pesanan **tetap `Menunggu`** agar kurir memulai transisi dari `Menunggu -> Diproses`), dan kurir berubah menjadi `Mengantar`.
6. Aman dipanggil berulang: pesanan yang sudah memiliki batch tidak ditugaskan dua kali. Jika tidak ada pesanan menunggu atau kurir tersedia, respons tetap `200` dengan `batches_created: 0`.

Respons berisi `message`, `batches_created`, `orders_assigned`, `batches` (`id`, `courier_id`, `courier_name`, `zona`, `status_batch`, `order_ids`, `jumlah_pesanan`), dan `remaining_waiting_orders`.

Contoh kondisi seed (4 pesanan `Menunggu` di 4 zona berbeda, 2 kurir `Tersedia`: Joko dengan total antaran 73 dan Siti dengan 96): Auto-Assign membuat 2 batch berisi 1 pesanan masing-masing (Joko mendapat pesanan tertua zona Barat, Siti mendapat pesanan berikutnya zona Selatan), lalu `remaining_waiting_orders = 2`.

### Integritas Status & Batch (Admin)

- `batch_id IS NULL` hanya boleh untuk pesanan berstatus `Menunggu`.
- Pesanan non-`Menunggu` wajib memiliki `batch_id` (selain itu `409`).
- Zona pesanan harus sama dengan zona batch tujuannya (`409` jika berbeda).
- Pesanan tidak dapat ditambahkan ke batch berstatus `Selesai` (`409`).
- Jika fitur AI (`jarak_km`, `antrean_dapur`, `cuaca`, `jam_sibuk`) diubah, `predicted_eta` dan `risk_label` dihitung ulang otomatis.
- Setiap perubahan status/batch/hapus pesanan menyinkronkan batch lama & baru:
  - Batch menjadi `Selesai` bila tidak punya pesanan atau seluruh pesanannya `Tiba`; selain itu `Aktif`.
  - Batch belum selesai → kurir `Mengantar`.
  - Batch selesai → kurir kembali `Tersedia` hanya jika tidak ada batch `Aktif` lain.
- Kurir tidak dapat diubah menjadi `Tersedia` selama masih memiliki pesanan aktif yang belum `Tiba` (`409`).
- Kurir yang masih memiliki riwayat batch tidak dapat dihapus (`409`, FK `RESTRICT`). Kurir baru tanpa batch dapat dihapus; akun login tertaut (jika ada) ikut dihapus.
- Saat membuat kurir dengan akun login, `username` dan `password` harus diisi bersamaan (password minimal 6 karakter, username unik).

### Alur Kurir

- Kurir hanya dapat mengakses/mengubah pesanan pada batch miliknya sendiri (`403` untuk batch/order kurir lain).
- Transisi status wajib berurutan: `Menunggu -> Diproses -> Diantar -> Tiba`.
- Transisi yang melompat, mundur, atau mengulang status yang sama ditolak `409`.
- Setiap pesanan yang menjadi `Tiba` menambah `total_antaran` kurir sebanyak 1.
- Saat seluruh pesanan dalam batch sudah `Tiba`, batch menjadi `Selesai` dan kurir otomatis kembali `Tersedia` (kecuali masih memiliki batch `Aktif` lain).
- Respons update berisi data pesanan + `courier_status`, `batch_completed`, `courier_released`, `next_status`, dan `message`.

### Alur Pelanggan

- `customer_name` pesanan baru selalu diambil dari `nama_lengkap` akun pelanggan yang login.
- Field wajib: `menu_summary`, `zona`, `jarak_km`, `cuaca`.
- `jam_sibuk` opsional; jika tidak diisi, dideteksi otomatis dari jam WIB (11:00–13:00 dan 17:00–20:00 dianggap jam sibuk).
- `antrean_dapur` opsional; jika tidak diisi, dihitung otomatis dari jumlah pesanan aktif di dapur (status `Menunggu` atau `Diproses`) saat pemesanan dibuat.
- ETA dan label risiko dihitung memakai model Random Forest.
- Daftar pesanan pelanggan difilter berdasarkan nama pelanggan akun yang login. Tracking dapat dilakukan berdasarkan ID pesanan (mode simulasi), menampilkan 4 tahap progres: `Menunggu`, `Diproses`, `Diantar`, `Tiba`.

## Contoh Pemakaian Endpoint

```powershell
# 1. Login admin dan simpan token
$login = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/login `
  -ContentType "application/json" `
  -Body '{"username": "admin", "password": "admin123"}'
$headers = @{ Authorization = "Bearer $($login.access_token)" }

# Profil pengguna aktif
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/auth/me -Headers $headers

# 2. Prediksi ETA (khusus admin)
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/ai/predict `
  -Headers $headers -ContentType "application/json" `
  -Body '{"jarak_km": 4.2, "antrean_dapur": 8, "cuaca": 1, "jam_sibuk": 1}'
# -> predicted_eta: 38, risk_label: "Risiko Telat"

# Evaluasi model (MAE pada data uji)
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/ai/evaluate -Headers $headers

# 3. Auto-Assign pesanan Menunggu ke kurir Tersedia
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/admin/auto-assign -Headers $headers

# 4. Buat pesanan baru sebagai admin
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/admin/orders `
  -Headers $headers -ContentType "application/json" `
  -Body '{"customer_name":"Budi Pelanggan","menu_summary":"Pizza Pepperoni Large","zona":"Utara","jarak_km":3.4,"cuaca":0,"jam_sibuk":1,"antrean_dapur":10}'

# 5. Tambah kurir sekaligus akun login kurir
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/admin/couriers `
  -Headers $headers -ContentType "application/json" `
  -Body '{"nama_kurir":"Rizky Maulana","status":"Tersedia","username":"rizky","password":"rahasia123"}'

# 6. Logout (cabut token)
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/logout -Headers $headers
```

```powershell
# Alur kurir: login, lihat tugas, update status pengantaran
$klogin = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/login `
  -ContentType "application/json" -Body '{"username": "kurir", "password": "kurir123"}'
$kheaders = @{ Authorization = "Bearer $($klogin.access_token)" }

Invoke-RestMethod -Uri http://127.0.0.1:8000/api/kurir/deliveries -Headers $kheaders

# Transisi berurutan untuk pesanan #6 (batch Budi Santoso)
Invoke-RestMethod -Method Patch -Uri http://127.0.0.1:8000/api/kurir/orders/6/status `
  -Headers $kheaders -ContentType "application/json" -Body '{"status": "Diantar"}'
Invoke-RestMethod -Method Patch -Uri http://127.0.0.1:8000/api/kurir/orders/6/status `
  -Headers $kheaders -ContentType "application/json" -Body '{"status": "Tiba"}'
```

```powershell
# Alur pelanggan: login, buat pesanan (ETA otomatis), tracking
$plogin = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/login `
  -ContentType "application/json" -Body '{"username": "pelanggan", "password": "pelanggan123"}'
$pheaders = @{ Authorization = "Bearer $($plogin.access_token)" }

$order = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/pelanggan/orders `
  -Headers $pheaders -ContentType "application/json" `
  -Body '{"menu_summary": "Pizza Pepperoni Large + 2x Cola", "zona": "Utara", "jarak_km": 3.4, "cuaca": 0}'
$order | Select-Object id, predicted_eta, risk_label, status

Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/pelanggan/orders/$($order.id)/tracking" -Headers $pheaders
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/pelanggan/orders -Headers $pheaders
```

Contoh respons `GET /api/pelanggan/orders/{order_id}/tracking`:

```json
{
  "id": 14,
  "customer_name": "Rina Wijaya",
  "menu_summary": "Pizza Pepperoni Large + 2x Cola",
  "zona": "Utara",
  "jarak_km": 3.4,
  "cuaca": 0,
  "jam_sibuk": 0,
  "antrean_dapur": 7,
  "predicted_eta": 29,
  "risk_label": "Aman",
  "status": "Menunggu",
  "batch_id": null,
  "batch_zona": null,
  "batch_status": null,
  "courier_id": null,
  "courier_name": null,
  "created_at": "2026-12-23T02:40:00+00:00",
  "current_step": 0,
  "progress": [
    {"status": "Menunggu", "label": "Pesanan diterima dan masuk antrean dapur", "completed": true},
    {"status": "Diproses", "label": "Pesanan sedang diproses di dapur", "completed": false},
    {"status": "Diantar", "label": "Pesanan sedang diantar oleh kurir", "completed": false},
    {"status": "Tiba", "label": "Pesanan telah tiba di alamat pelanggan", "completed": false}
  ],
  "is_completed": false
}
```

> Nilai `predicted_eta`, `antrean_dapur`, dan `created_at` adalah ilustrasi; nilai aktual dihitung saat runtime.

## Fitur AI: Prediksi ETA & Evaluasi Model (MAE)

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

> `GET /api/ai/evaluate` mengembalikan metrik tersimpan bila model sudah ada. Gunakan `?retrain=true` atau `POST /api/ai/train` setelah data historis berubah agar model dan metrik diperbarui. Input tidak valid (jarak <= 0, antrean < 0, cuaca/jam_sibuk bukan 0/1) ditolak dengan HTTP `422`. Sejak Fase 3, seluruh endpoint `/api/ai/*` hanya dapat diakses admin yang sudah login.

## Akun Demo

| Role | Username | Password | Nama lengkap |
|---|---|---|---|
| Admin | `admin` | `admin123` | Admin Cabang |
| Kurir | `kurir` | `kurir123` | Budi Santoso (tertaut ke kurir #1) |
| Pelanggan | `pelanggan` | `pelanggan123` | Rina Wijaya |

Password disimpan sebagai hash bcrypt di kolom `users.password_hash`. Kredensial di atas hanya untuk demonstrasi. Admin juga dapat membuat akun kurir baru melalui `POST /api/admin/couriers` dengan menyertakan `username` dan `password`.

## Data Hasil Seeding

- **3 akun demo**, **5 kurir** (3 `Mengantar`, 2 `Tersedia`; total antaran 73–184).
- **200 baris `historical_deliveries`** deterministik (seed RNG 42): jarak 1,0–9,5 km, antrean dapur 0–24, ~30% hujan, ~35% jam sibuk, waktu aktual 18–66 menit (rata-rata ±38,6 menit — mendekati baseline PRD 38 menit).
- **4 batch pengantaran:** 3 `Aktif` (zona Utara, Timur, Pusat; masing-masing 2–3 pesanan) dan 1 `Selesai` (zona Selatan).
- **12 pesanan aktif** yang tersebar di 5 zona (Utara 3, Selatan 2, Timur 2, Barat 1, Pusat 4):
  - Status: `Menunggu` 4 (belum punya batch, siap di-Auto-Assign), `Diproses` 3, `Diantar` 3, `Tiba` 2.
  - Label risiko: `Aman` 6, `Risiko Telat` 6.
- Tabel `user_sessions` kosong setelah seeding (sesi dibuat saat login).

> Nilai `predicted_eta` dan `risk_label` pada 12 pesanan seed dihitung dengan heuristik placeholder di `seed.py` agar data awal konsisten. Prediksi untuk pesanan baru (admin maupun pelanggan) menggunakan modul AI (`predict_eta`) yang telah tersedia.

## Keamanan & Integritas Data

- `.env` masuk `.gitignore`; hanya `.env.example` berisi placeholder yang boleh di-commit. File `.env` tidak pernah ikut terlacak di index maupun riwayat Git.
- Audit repositori tidak menemukan connection string Neon asli, password database, API key, atau secret lain di file yang dilacak; dokumentasi hanya memuat placeholder.
- Password di-hash dengan bcrypt; token sesi dibuat acak secara kriptografis dan hanya disimpan sebagai hash SHA-256 di database.
- Endpoint dilindungi bearer token + pengecekan role (401/403); data kurir & pelanggan dibatasi sesuai kepemilikan.
- Semua nama pelanggan, nomor, dan alamat adalah data dummy.

## Pengujian & Audit

Repositori belum memiliki suite test otomatis khusus; pengujian dilakukan secara terarah memakai PostgreSQL lokal dan browser:

- **Pemeriksaan statis:** kompilasi seluruh modul Python dan pemeriksaan sintaks seluruh JavaScript frontend.
- **API:** health check, login 3 role, proteksi `401/403`, CRUD pesanan & kurir, prediksi/evaluasi AI, Auto-Assign, transisi status kurir berurutan, tracking pelanggan, dan revokasi token saat logout.
- **Browser:** 10 halaman termuat, redirect login sesuai role, dashboard Admin & Kurir, detail pengantaran, validasi form pemesanan pelanggan, dan Domino's Tracker.
- **AI:** pelatihan ulang dari 200 baris `historical_deliveries` menghasilkan **MAE 2,5520 menit**, RMSE 3,0540, dan R² 0,9101 pada 40 baris data uji.
- **Keamanan repositori:** `.env` tidak terlacak; hanya placeholder aman yang ada di `.env.example` dan README.

## Status & Rencana Fase

- ~~**Fase 1 — Fondasi & Database:** skema PostgreSQL, model ORM, seeder data dummy, `/health`.~~ (selesai)
- ~~**Fase 2 — Modul AI:** pelatihan model regresi, penyimpanan model, endpoint prediksi ETA, dan evaluasi MAE.~~ (selesai)
- ~~**Fase 3 — Logika Bisnis & Auto-Assign:** autentikasi berbasis role, CRUD pesanan/kurir, batching maksimal 3 pesanan se-zona ke kurir `Tersedia`, pembaruan status pengiriman berurutan dengan auto-release, pemesanan pelanggan dengan ETA AI, dan tracking.~~ (selesai)
- ~~**Fase 4 — Antarmuka (tahap 1):** 6 halaman utama (Login, Dashboard Admin, Manajemen Pesanan, Panel AI & Evaluasi Model, Auto-Assign & Rute Kurir, Manajemen Kurir) dengan Tailwind CSS dan Chart.js, dilayani FastAPI di `/login` dan `/admin/*`.~~ (selesai)
- ~~**Fase 5 — Antarmuka Web Lengkap:** 4 halaman operasional kurir & pelanggan (Dashboard Kurir, Detail Pengantaran, Pemesanan Baru, Pelacakan Pesanan), shell role-aware, dan redirect login langsung ke dashboard masing-masing role.~~ (selesai)
- ~~**Fase 6 — Pengujian & Dokumentasi:** audit keamanan repositori (`.env`/kredensial), pengujian alur utama API & browser, serta README lengkap.~~ (selesai)
