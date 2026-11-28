# Sukan River Tubing — Integrated Laravel & React Monolith

Aplikasi resmi dan platform manajemen operasional terpadu **Sukan River Tubing** (Panembangan, Cilongok, Banyumas), dibangun dengan arsitektur **Laravel Monolithic Application** terintegrasi langsung dengan **React.js** dan **Vite** dalam satu *root directory*.

---

## 1. Arsitektur & Teknologi

Sistem ini menggabungkan keandalan Laravel sebagai *backend core* dengan ketangguhan React.js sebagai antarmuka pengguna interaktif (SPA) yang dimuat langsung melalui Blade dan dikompilasi oleh Vite:

- **Backend Framework:** Laravel 12 (PHP 8.2+)
- **Frontend Framework:** React.js 19 + React Router DOM
- **Build Tool:** Vite 7 + `@vitejs/plugin-react` + Laravel Vite Plugin
- **Styling:** Tailwind CSS v4 dengan sistem variabel warna alam & river tubing
- **Autentikasi Admin:** JSON Web Token (JWT) via `firebase/php-jwt` dengan mekanisme verifikasi, kedaluwarsa, dan *token invalidation/blacklist*.
- **Database:** MySQL / MariaDB dengan UUID Primary Key, Eloquent Relationships, Migrations, dan Seeders.

---

## 2. Struktur Direktori Proyek

Proyek ini tidak memisahkan backend dan frontend menjadi folder proyek terpisah, melainkan menyatukannya sesuai standar arsitektur monolitik Laravel:

```text
SUKANRIVERTUBING/
├── app/
│   ├── Http/
│   │   ├── Controllers/          # API & Web Controllers
│   │   │   ├── AuthController.php
│   │   │   ├── ReservationController.php
│   │   │   ├── ScheduleController.php
│   │   │   ├── GroupingController.php
│   │   │   ├── GuideController.php
│   │   │   ├── PaymentController.php
│   │   │   ├── ChangeRequestController.php
│   │   │   ├── DashboardController.php
│   │   │   └── SettingController.php
│   │   └── Middleware/
│   │       └── JwtAdminMiddleware.php   # Proteksi endpoint admin via Bearer JWT
│   ├── Models/                   # 12 Eloquent Models dengan UUID & Relasi
│   │   ├── Admin.php
│   │   ├── Schedule.php
│   │   ├── Reservation.php
│   │   ├── Payment.php
│   │   ├── PaymentHistory.php
│   │   ├── Group.php
│   │   ├── GroupMember.php
│   │   ├── GroupStatusHistory.php
│   │   ├── Guide.php
│   │   ├── GuideAssignment.php
│   │   ├── ChangeRequest.php
│   │   └── Setting.php
│   └── Services/                 # Business Logic & Service Layer
│       ├── JwtService.php
│       ├── ReservationService.php
│       ├── ScheduleService.php
│       ├── GroupingService.php
│       ├── GuideService.php
│       ├── PaymentService.php
│       └── AdminDashboardService.php
├── database/
│   ├── migrations/               # Struktur tabel database MySQL
│   └── seeders/                  # Data awal jadwal, admin, dan pemandu
├── resources/
│   ├── css/
│   │   └── app.css               # Styling & tokens warna hijau hutan (#247844)
│   ├── js/                       # Seluruh Source Code React.js
│   │   ├── app.jsx               # Entry point React & Router SPA
│   │   ├── contexts/
│   │   │   └── AuthContext.jsx   # State autentikasi JWT admin
│   │   ├── services/
│   │   │   └── api.js            # Axios client dengan interceptor JWT
│   │   ├── layouts/
│   │   │   ├── PublicLayout.jsx  # Header publik, navigasi, footer, modal
│   │   │   └── AdminLayout.jsx   # Sidebar admin, topbar, profil admin
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── ReservationModal.jsx
│   │   │   └── ChangeRequestModal.jsx
│   │   └── pages/
│   │       ├── HomePage.jsx             # Landing page wisata
│   │       ├── SchedulePage.jsx         # Cek ketersediaan kuota slot jam
│   │       ├── CheckReservationPage.jsx # Lacak status tiket / WhatsApp
│   │       └── admin/
│   │           ├── AdminLoginPage.jsx
│   │           ├── AdminDashboardPage.jsx
│   │           ├── AdminReservationsPage.jsx
│   │           ├── AdminSchedulesPage.jsx
│   │           ├── AdminGroupingPage.jsx
│   │           ├── AdminGuidesPage.jsx
│   │           ├── AdminGuideHonorPage.jsx
│   │           ├── AdminConfirmationPage.jsx
│   │           ├── AdminPaymentsPage.jsx
│   │           ├── AdminReportsPage.jsx
│   │           └── AdminSettingsPage.jsx
│   └── views/
│       └── app.blade.php         # Single Blade entry point
├── routes/
│   ├── api.php                   # Endpoint RESTful API publik & admin JWT
│   └── web.php                   # Catch-all route ke app.blade.php
├── public/
│   ├── build/                    # Hasil kompilasi Vite (JS/CSS/Manifest)
│   └── images/                   # Asset gambar resmi wisata Panembangan
└── tests/
    └── Feature/                  # Pengujian fitur Auth & Reservasi
```

---

## 3. Fitur Utama

### A. Sisi Pengunjung (Publik)
1. **Beranda Interaktif:** Hero section, keunggulan wisata, fasilitas & paket tiket reguler Rp 25.000/orang, 4 langkah reservasi mudah, galeri foto sungai, testimoni, FAQ, dan kontak basecamp Panembangan.
2. **Jadwal & Kuota Real-Time:** Filter tanggal kalender (14 hari ke depan), slot jam keberangkatan (08:30, 10:00, 13:00, 14:30 WIB), indikator kuota terisi/tersedia, badge ketersediaan.
3. **Formulir Reservasi Instan:** Perhitungan tarif otomatis, data kontak WhatsApp, pemilihan opsi pengelompokan (*Wait Group*, *Complete*, *Depart Now*), dan pemilihan metode pembayaran (Transfer BCA, Bayar di Tempat, DP).
4. **Cek Tiket & Reservasi:** Pelacakan status tiket via kode reservasi (`SRT-YYMMDD-XXX`) atau nomor WhatsApp.
5. **Permohonan Perubahan (Self-Service):** Form online pengajuan pindah jadwal (*reschedule*), ubah jumlah peserta, atau pembatalan.

### B. Sisi Admin (Operasional & Manajemen)
1. **Autentikasi JWT:** Login terproteksi token Bearer JWT dengan hashing bcrypt, verifikasi token di setiap *request*, dan *logout blacklist*.
2. **Dashboard Operasional:** Metrik total reservasi, jumlah peserta, reservasi terkonfirmasi, kloter aktif di sungai, kesiapan river guide, dan pendapatan kas.
3. **Manajemen Reservasi:** Pembaruan status (Terkonfirmasi, Selesai, Batal) dan penyesuaian jumlah peserta aktual di lapangan.
4. **Jadwal & Kuota:** Tambah slot jam baru, sesuaikan kapasitas (default 60 orang), aktifkan/nonaktifkan sesi.
5. **Manajemen Pengelompokan (Kloter):** Pembuatan ID kloter (`GRP-XXXX`), memasukkan reservasi ke dalam kelompok ideal (~7 peserta), dan kontrol status keberangkatan (*NEW* -> *IN_PROGRESS* -> *DONE*).
6. **Data Pemandu (River Guide):** Pengelolaan data guide lokal rescue, no telepon, tarif standar, dan status kesiapan (*TERSEDIA*, *DITUGASKAN*, *TIDAK_AKTIF*).
7. **Rekapitulasi Honor Pemandu:** Perhitungan total honor penugasan guide per kloter dan aksi pelunasan pembayaran honor.
8. **Verifikasi Pembayaran:** Pencatatan transfer masuk, pelunasan pembayaran kasir loket, dan pencatatan nomor transaksi.
9. **Konfirmasi Perubahan:** Approval atau penolakan pengajuan *reschedule* dari pengunjung.
10. **Laporan & Rekapitulasi:** Ringkasan omzet kotor, beban honor pemandu, surplus desa, dan fungsi cetak/PDF laporan.
11. **Pengaturan Sistem:** Konfigurasi tarif tiket per orang, ukuran kelompok ideal, nomor rekening bank, dan kontak WhatsApp CS.

---

## 4. Cara Menjalankan Proyek

### Kredensial Default Admin
- **URL Admin:** `http://localhost:8088/#/admin/login`
- **Email:** `admin@sukanrivertubing.com`
- **Password:** `admin123`

### Menjalankan Backend Laravel
```bash
php artisan serve --port=8088
```

### Menjalankan Frontend Vite (Mode Development)
```bash
npm run dev
```

### Mengompilasi Frontend (Mode Production)
```bash
npm run build
```

### Menjalankan Testing Otomatis
```bash
php artisan test
```
*(Seluruh unit dan feature test dijamin 100% PASS).*
