import React from 'react';
import { CalendarDays, ClipboardCheck, Users, BadgeCheck } from 'lucide-react';

export default function ReservationStepsSection() {
  const steps = [
    {
      num: 1,
      icon: CalendarDays,
      title: 'Pilih Tanggal & Jadwal',
      desc: 'Lihat jadwal tersedia beserta sisa kapasitasnya secara real-time.',
    },
    {
      num: 2,
      icon: ClipboardCheck,
      title: 'Isi Data Peserta',
      desc: 'Nama, nomor WhatsApp, dan jumlah peserta. Tanpa registrasi akun.',
    },
    {
      num: 3,
      icon: Users,
      title: 'Pilih Pengelompokan',
      desc: 'Tunggu kelompok atau tetap berangkat — sesuai kebutuhan Anda.',
    },
    {
      num: 4,
      icon: BadgeCheck,
      title: 'Bayar & Dapatkan Kode',
      desc: 'Pilih metode Lunas atau Bayar di Tempat. Kode reservasi langsung terbit.',
    },
  ];

  return (
    <section className="bg-[oklch(0.975_0.006_150)] py-20">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="mb-10 mx-auto max-w-2xl text-center">
          <p className="mb-2 text-sm font-bold uppercase tracking-widest text-[#247844]">Cara Reservasi</p>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#18251c] sm:text-3xl">
            Hanya 4 Langkah Mudah
          </h2>
          <p className="mt-3 text-[#5d6a61]">
            Tanpa perlu membuat akun — reservasi langsung sebagai tamu.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.num} className="relative rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-sm">
                <span className="absolute -top-3 left-6 flex h-7 w-7 items-center justify-center rounded-full bg-[#247844] text-sm font-extrabold text-white shadow">
                  {s.num}
                </span>
                <Icon className="mb-3 h-7 w-7 text-[#247844]" />
                <h3 className="font-extrabold text-[#18251c]">{s.title}</h3>
                <p className="mt-1.5 text-sm text-[#5d6a61]">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
