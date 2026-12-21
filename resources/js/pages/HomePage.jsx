import React from 'react';
import { Link } from 'react-router-dom';
import {
  Waves,
  ShieldCheck,
  Users,
  Compass,
  Star,
  Clock,
  MapPin,
  Calendar,
  CheckCircle,
  HelpCircle,
  Sparkles,
  ArrowRight,
  PhoneCall
} from 'lucide-react';

export default function HomePage({ onOpenBooking }) {
  const features = [
    {
      icon: ShieldCheck,
      title: 'Keamanan Prioritas Utama',
      desc: 'Setiap peserta dilengkapi pelampung berstandar SNI, helm pelindung benturan, serta briefing keselamatan komprehensif sebelum meluncur.',
    },
    {
      icon: Compass,
      title: 'Pemandu Lokal Berpengalaman',
      desc: 'Didampingi oleh river guide terlatih bersertifikat rescue air yang memahami karakteristik setiap jeram dan arus Sungai Sukan.',
    },
    {
      icon: Sparkles,
      title: 'Alam Asri Panembangan',
      desc: 'Menyusuri jernihnya air sungai yang diapit oleh persawahan terasering hijau dan pepohonan rimbun kaki Gunung Slamet.',
    },
    {
      icon: Users,
      title: 'Sistem Kloter Nyaman',
      desc: 'Setiap 1 rombongan kecil didampingi 1 pemandu khusus sehingga pengalaman tubing lebih aman, akrab, dan menyenangkan.',
    },
  ];

  const galleryImages = [
    { src: '/images/hero-1.jpg', alt: 'Keseruan Menyusuri Arus Sungai Sukan' },
    { src: '/images/about-1.jpg', alt: 'Pemandangan Asri Panembangan' },
    { src: '/images/river-1.jpg', alt: 'Arung Jeram Tubing Seru' },
    { src: '/images/gallery-1.jpg', alt: 'Rombongan Komunitas & Wisatawan' },
    { src: '/images/gallery-2.jpg', alt: 'Spot Foto Alami Air Terjun' },
    { src: '/images/gallery-3.jpg', alt: 'Briefing Keamanan Bersama Pemandu' },
  ];

  const testimonials = [
    {
      name: 'Rizky Pratama',
      role: 'Wisatawan Keluarga dari Purwokerto',
      comment: 'Pengalaman luar biasa! Pemandunya ramah dan sangat sigap menjaga anak-anak. Airnya jernih dan jeramnya seru tapi tetap aman. Sangat direkomendasikan!',
      rating: 5,
    },
    {
      name: 'Dewi Anggraini',
      role: 'Komunitas Mahasiswa Unsoed',
      comment: 'Harganya sangat terjangkau hanya Rp 25.000 sudah dapat fasilitas lengkap plus helm dan pelampung bagus. Dokumentasi foto dari pemandunya juga keren!',
      rating: 5,
    },
    {
      name: 'Bambang Setyawan',
      role: 'Rombongan Gathering Kantor',
      comment: 'Sistem reservasi online-nya rapi banget. Kita datang langsung siap jalan tanpa nunggu antre ban. Desa Panembangan udaranya adem!',
      rating: 5,
    },
  ];

  const faqs = [
    {
      q: 'Apakah aman untuk pemula dan anak-anak?',
      a: 'Sangat aman! Jalur tubing telah ditata dengan baik, arusnya bervariasi dari tenang hingga jeram sedang. Anak-anak usia di atas 6 tahun diperbolehkan dengan pendampingan guide khusus.',
    },
    {
      q: 'Berapa tarif tiket dan apa saja yang didapatkan?',
      a: 'Tarif tiket reguler adalah Rp 25.000 per orang. Sudah termasuk ban tubing, pelampung (life jacket), helm pelindung, pemandu profesional, dokumentasi, air mineral, dan asuransi lokal.',
    },
    {
      q: 'Berapa lama durasi pengarungan sungai?',
      a: 'Durasi pengarungan sekitar 60 hingga 90 menit menempuh rute kurang lebih 1,5 km menyusuri keindahan alami Desa Panembangan.',
    },
    {
      q: 'Bagaimana jika cuaca hujan lebat atau debit air naik?',
      a: 'Keselamatan adalah prioritas nomor satu. Jika debit air melebihi batas aman, jadwal akan di-reschedule secara fleksibel atau dana dikembalikan tanpa potongan.',
    },
  ];

  return (
    <div className="space-y-16 sm:space-y-24 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#e5f2ea]/60 via-[#fcfefc] to-white pt-8 pb-16 sm:pt-16 sm:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Column Text */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e5f2ea] px-3.5 py-1.5 text-xs font-semibold text-[#21432e] border border-[#247844]/20 shadow-xs">
                <span className="flex h-2 w-2 rounded-full bg-[#247844]"></span>
                Wisata Resmi Desa Panembangan, Cilongok, Banyumas
              </div>

              <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#18251c] leading-[1.15]">
                Rasakan Sensasi Derasnya <span className="text-[#247844]">Sungai Sukan</span>
              </h1>

              <p className="text-base sm:text-lg text-[#5d6a61] max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                Nikmati petualangan river tubing seru menyusuri jeram alami Sungai Sukan dengan panorama pedesaan asri, udara segar kaki Gunung Slamet, dan standar keselamatan terjamin.
              </p>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                <button
                  onClick={onOpenBooking}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#247844] px-6 py-3.5 text-sm font-semibold text-white shadow-md hover:bg-[#1e663a] transition-all cursor-pointer hover:shadow-lg"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Reservasi Sekarang</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <Link
                  to="/jadwal"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce4dd] bg-white px-5 py-3.5 text-sm font-semibold text-[#18251c] shadow-xs hover:bg-[#ecf2ed] transition-all"
                >
                  <Clock className="w-4 h-4 text-[#247844]" />
                  <span>Lihat Jadwal & Kuota</span>
                </Link>
              </div>

              {/* Stats Highlights */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-[#dce4dd] max-w-md mx-auto lg:mx-0">
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-[#247844]">Rp 25K</div>
                  <div className="text-xs text-[#5d6a61] mt-0.5">Tiket / Orang</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-[#18251c]">4.9 ★</div>
                  <div className="text-xs text-[#5d6a61] mt-0.5">Rating Wisatawan</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-[#18251c]">7 Slot</div>
                  <div className="text-xs text-[#5d6a61] mt-0.5">Kapasitas / Sesi</div>
                </div>
              </div>
            </div>

            {/* Right Column Hero Image */}
            <div className="lg:col-span-5 relative">
              <div className="relative mx-auto max-w-md lg:max-w-none">
                <div className="aspect-[4/3] rounded-3xl overflow-hidden shadow-2xl border-4 border-white">
                  <img
                    src="/images/hero-1.jpg"
                    alt="River Tubing di Sukan Banyumas"
                    className="w-full h-full object-cover transform hover:scale-105 transition-duration-500 transition-transform"
                  />
                </div>

                {/* Floating Badge */}
                <div className="absolute -bottom-6 -left-4 sm:bottom-4 sm:-left-6 bg-white/95 backdrop-blur-md p-4 rounded-2xl shadow-xl border border-[#dce4dd] flex items-center gap-3.5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e5f2ea] text-[#247844]">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#18251c] block">Peralatan Standar SNI</span>
                    <span className="text-[11px] text-[#5d6a61] block">Life Jacket & Helm Wajib</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Keunggulan & Fitur */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <span className="text-xs font-bold tracking-wider uppercase text-[#247844]">Keunggulan Kami</span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#18251c]">
            Mengapa Memilih Sukan River Tubing?
          </h2>
          <p className="text-sm text-[#5d6a61]">
            Kami menggabungkan sensasi petualangan alam terbuka dengan pelayanan ramah dan sistem manajemen keselamatan modern.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#e5f2ea] text-[#247844]">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-[#18251c]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[#5d6a61] leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Paket & Fasilitas */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-[#142c1f] text-white p-8 sm:p-12 lg:p-16 relative overflow-hidden">
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#203c2c] text-[#3b9555] border border-[#284434]">
                Paket Resmi & Transparan
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                Paket Tubing Reguler — Rp 25.000 / Orang
              </h2>
              <p className="text-sm sm:text-base text-[#a2b5a7] leading-relaxed">
                Tanpa biaya tersembunyi. Satu tiket sudah mencakup seluruh perlengkapan pelindung, pendampingan pemandu rescue, dan fasilitas basecamp.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {[
                  'Ban River Tubing Berkualitas',
                  'Pelampung Renang Standar SNI',
                  'Helm Pelindung Benturan',
                  'Pemandu / River Guide Rescue',
                  'Dokumentasi Foto Aksi',
                  'Air Mineral Segar',
                  'Kamar Bilas & Toilet Bersih',
                  'Asuransi Keselamatan Lokal',
                ].map((fac, i) => (
                  <div key={i} className="flex items-center gap-2.5 text-xs sm:text-sm text-[#e3eae4]">
                    <CheckCircle className="w-4 h-4 text-[#3b9555] shrink-0" />
                    <span>{fac}</span>
                  </div>
                ))}
              </div>

              <div className="pt-4">
                <button
                  onClick={onOpenBooking}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3b9555] px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-[#327e48] transition-all cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Ambil Paket Ini Sekarang</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border-2 border-[#284434] shadow-2xl">
                <img
                  src="/images/about-1.jpg"
                  alt="Paket Tubing Panembangan"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Alur Reservasi (4 Langkah Mudah) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <span className="text-xs font-bold tracking-wider uppercase text-[#247844]">Panduan Praktis</span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#18251c]">
            4 Langkah Mudah Berwisata Tubing
          </h2>
          <p className="text-sm text-[#5d6a61]">
            Pesan tiket online dari rumah, konfirmasi jadwal, dan nikmati petualangan tanpa antre lama di loket.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              step: '01',
              title: 'Pilih Jadwal & Slot',
              desc: 'Tentukan tanggal dan sesi keberangkatan (08:30, 10:00, 13:00, atau 14:30 WIB) sesuai rencana liburan Anda.',
            },
            {
              step: '02',
              title: 'Lengkapi Data Pemesan',
              desc: 'Isi nama, jumlah peserta, nomor WhatsApp aktif, dan preferensi kelompok (gabung kloter atau mandiri).',
            },
            {
              step: '03',
              title: 'Pilih Metode Pembayaran',
              desc: 'Tersedia Pembayaran Lunas (QRIS & Transfer Bank BCA dengan upload bukti) atau Bayar di Lokasi saat tiba.',
            },
            {
              step: '04',
              title: 'Dapatkan Kode & Meluncur',
              desc: 'Simpan kode tiket resmi (SRT-XXXXXX), tunjukkan ke petugas kasir Panembangan, dan siap mengarungi sungai!',
            },
          ].map((s, idx) => (
            <div
              key={idx}
              className="relative rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs"
            >
              <div className="text-3xl font-black text-[#247844]/20 mb-3">{s.step}</div>
              <h3 className="text-base font-bold text-[#18251c] mb-2">{s.title}</h3>
              <p className="text-xs sm:text-sm text-[#5d6a61] leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Galeri Foto */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <span className="text-xs font-bold tracking-wider uppercase text-[#247844]">Galeri Dokumentasi</span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#18251c] mt-1">
              Momen Seru di Sungai Sukan
            </h2>
          </div>
          <button
            onClick={onOpenBooking}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#247844] hover:underline"
          >
            <span>Reservasi Sekarang</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {galleryImages.map((img, i) => (
            <div key={i} className="aspect-[4/3] rounded-2xl overflow-hidden shadow-xs border border-[#dce4dd] group">
              <img
                src={img.src}
                alt={img.alt}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Testimoni Pengunjung */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <span className="text-xs font-bold tracking-wider uppercase text-[#247844]">Ulasan Pengunjung</span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#18251c]">
            Apa Kata Mereka yang Sudah Mencoba?
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map((t, idx) => (
            <div key={idx} className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex gap-1 text-amber-400">
                  {[...Array(t.rating)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400" />
                  ))}
                </div>
                <p className="text-xs sm:text-sm text-[#5d6a61] italic leading-relaxed">
                  "{t.comment}"
                </p>
              </div>
              <div className="pt-4 border-t border-[#dce4dd] mt-4">
                <h4 className="text-sm font-bold text-[#18251c]">{t.name}</h4>
                <p className="text-[11px] text-[#5d6a61]">{t.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ Section */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-3 mb-10">
          <span className="text-xs font-bold tracking-wider uppercase text-[#247844]">Tanya Jawab</span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#18251c]">
            Pertanyaan yang Sering Diajukan
          </h2>
        </div>

        <div className="space-y-4">
          {faqs.map((f, idx) => (
            <div key={idx} className="rounded-2xl border border-[#dce4dd] bg-white p-5 sm:p-6 shadow-xs">
              <h3 className="text-sm sm:text-base font-bold text-[#18251c] flex items-center gap-2.5">
                <HelpCircle className="w-4 h-4 text-[#247844] shrink-0" />
                <span>{f.q}</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#5d6a61] mt-2.5 pl-6 leading-relaxed">
                {f.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Box / Banner Bawah */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-[#247844] to-[#1e5a38] text-white p-8 sm:p-12 text-center space-y-5 shadow-xl">
          <h2 className="text-2xl sm:text-4xl font-extrabold max-w-2xl mx-auto">
            Siap Merasakan Petualangan Seru di Desa Panembangan?
          </h2>
          <p className="text-sm sm:text-base text-white/90 max-w-xl mx-auto leading-relaxed">
            Pesan sekarang dan amankan slot pelampung Anda sebelum kehabisan kuota harian.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={onOpenBooking}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-[#247844] shadow-md hover:bg-[#e5f2ea] transition-all cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>Reservasi Sekarang</span>
            </button>
            <a
              href="https://wa.me/6281234567890?text=Halo%20Admin%20Sukan%20River%20Tubing,%20saya%20ingin%20tanya%20informasi%20wisata"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/40 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/20 transition-all"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Hubungi CS WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
