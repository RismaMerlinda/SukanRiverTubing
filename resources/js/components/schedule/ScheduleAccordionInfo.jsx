import React, { useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';

export default function ScheduleAccordionInfo({ idealGroupSize = 7 }) {
  const [openIndex, setOpenIndex] = useState(null);

  const toggle = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  const items = [
    {
      title: 'Ketentuan Reservasi',
      content:
        `Pemesanan dapat dilakukan mulai dari 1 orang. Rombongan di bawah ${idealGroupSize} orang dapat digabungkan dengan peserta lain dalam satu kloter keberangkatan.`,
    },
    {
      title: 'Pengelompokan Kloter Peserta',
      content: `Pengelompokan ideal dilakukan sebanyak ${idealGroupSize} orang per kloter dengan pendampingan pemandu lokal profesional.`,
    },
    {
      title: 'Aturan Keberangkatan',
      content:
        'Harap hadir di titik kumpul Balai Desa Panembangan 15 menit sebelum jam sesi Anda. Semua perlengkapan (helm, pelampung, ban) dan pemandu lokal telah disediakan.',
    },
  ];

  return (
    <div className="rounded-2xl border border-[#e5ebe6] bg-white divide-y divide-[#f0f4f1] overflow-hidden shadow-xs">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={item.title}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggle(idx)}
              className="w-full flex items-center justify-between p-4 text-left text-xs font-semibold text-[#18251c] hover:bg-slate-50/60 transition-colors cursor-pointer"
            >
              <span>{item.title}</span>
              <ChevronDown
                className={`h-4 w-4 text-[#5d6a61] transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isOpen && (
              <div className="px-4 pb-4 pt-1 text-xs text-[#5d6a61] leading-relaxed">
                {item.content}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
