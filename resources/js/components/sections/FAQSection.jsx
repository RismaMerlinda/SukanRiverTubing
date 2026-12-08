import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function FAQSection({ settings }) {
  const [openIndex, setOpenIndex] = useState(null);
  const idealGroupSize = Number(settings?.idealGroupSize ?? 7);

  const faqs = [
    {
      q: 'Apakah peserta wajib bisa berenang?',
      a: 'Tidak wajib. Setiap peserta wajib menggunakan pelampung dan helm yang telah kami sediakan, dan selalu didampingi pemandu berpengalaman di sepanjang jalur sungai.',
    },
    {
      q: 'Berapa usia minimal peserta?',
      a: 'Peserta minimal berusia 7 tahun. Anak-anak usia 7–12 tahun wajib didampingi orang tua atau pendamping dewasa dalam satu kelompok keberangkatan.',
    },
    {
      q: `Bagaimana sistem kelompok ${idealGroupSize} orang bekerja?`,
      a: `Keberangkatan ideal dikelompokkan ${idealGroupSize} orang. Jika pesanan Anda kurang dari ${idealGroupSize}, Anda bisa memilih menunggu penggabungan dengan peserta lain (membayar sesuai jumlah peserta) atau tetap berangkat dengan pembayaran dihitung ${idealGroupSize} orang.`,
    },
    {
      q: 'Metode pembayaran apa saja yang tersedia?',
      a: `Tersedia dua metode: Pembayaran Lunas (transfer bank ${settings?.bankName || 'BCA'}) atau Bayar di Tempat (pembayaran dilakukan langsung di lokasi Sukan River Tubing saat hari H).`,
    },
    {
      q: 'Bagaimana jika cuaca buruk di hari H?',
      a: 'Keamanan adalah prioritas kami. Jika kondisi sungai tidak memungkinkan, jadwal akan ditunda atau ditutup. Anda akan dihubungi via WhatsApp untuk penjadwalan ulang tanpa biaya tambahan.',
    },
    {
      q: 'Bagaimana cara melihat atau mengubah reservasi saya?',
      a: 'Gunakan halaman Cek Reservasi dengan memasukkan kode reservasi dan nomor WhatsApp Anda. Dari sana Anda dapat melihat status reservasi, pengelompokan, dan mengajukan perubahan.',
    },
  ];

  const toggleAccordion = (idx) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section className="bg-[oklch(0.975_0.006_150)] py-20 scroll-mt-16" id="faq">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <div className="mb-10 mx-auto max-w-2xl text-center">
          <p className="mb-2 text-sm font-bold uppercase tracking-widest text-[#247844]">FAQ</p>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#18251c] sm:text-3xl">
            Pertanyaan yang Sering Diajukan
          </h2>
        </div>

        <div className="rounded-2xl border border-[#dce4dd] bg-white px-5 shadow-sm divide-y divide-[#dce4dd]">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={idx} className="py-2">
                <button
                  type="button"
                  onClick={() => toggleAccordion(idx)}
                  className="flex w-full items-start justify-between gap-4 py-4 text-left text-sm font-bold text-[#18251c] hover:text-[#247844] transition-colors cursor-pointer"
                  aria-expanded={isOpen}
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#5d6a61] transition-transform duration-200 mt-0.5 ${
                      isOpen ? 'rotate-180 text-[#247844]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="pb-4 pt-1 text-sm text-[#5d6a61] leading-relaxed animate-in fade-in duration-200">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
