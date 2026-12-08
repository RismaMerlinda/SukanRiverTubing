import React from 'react';
import { LifeBuoy, UserCheck, TentTree, Camera } from 'lucide-react';

export default function AboutSection() {
  const points = [
    {
      icon: LifeBuoy,
      text: 'Ban tubing, pelampung, dan helm disediakan lengkap',
    },
    {
      icon: UserCheck,
      text: 'Pemandu berpengalaman mendampingi setiap keberangkatan',
    },
    {
      icon: TentTree,
      text: 'Suasana pedesaan yang sejuk jauh dari kebisingan',
    },
    {
      icon: Camera,
      text: 'Banyak spot foto alami di sepanjang jalur sungai',
    },
  ];

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 scroll-mt-16" id="tentang">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        {/* Left: Images Grid & Floating Badge */}
        <div className="relative">
          <div className="grid grid-cols-2 gap-4">
            <img
              src="/images/about-1.jpg"
              alt="Peserta tubing menyeberangi Sungai Sukan"
              className="h-64 w-full rounded-2xl object-cover shadow-lg"
            />
            <img
              src="/images/river-1.jpg"
              alt="Hijau alam sepanjang Sungai Sukan"
              className="mt-8 h-64 w-full rounded-2xl object-cover shadow-lg"
            />
          </div>

          {/* Floating badge */}
          <div className="absolute -bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-[#dce4dd] bg-white px-5 py-3 shadow-xl">
            <img
              src="/images/logo-sukan.png"
              alt="Logo Sukan River Tubing"
              className="h-8 w-8 object-contain shrink-0"
            />
            <div className="text-sm">
              <p className="font-bold leading-none text-[#18251c]">Sungai Sukan</p>
              <p className="mt-0.5 text-xs text-[#5d6a61]">Panembangan, Banyumas</p>
            </div>
          </div>
        </div>

        {/* Right: Content & List */}
        <div>
          <div className="mb-10">
            <p className="mb-2 text-sm font-bold uppercase tracking-widest text-[#247844]">Tentang Kami</p>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#18251c] sm:text-3xl">
              Wisata River Tubing Ala Desa yang Membumi
            </h2>
            <p className="mt-3 text-[#5d6a61]">
              Sukan River Tubing menghadirkan pengalaman menyusuri Sungai Sukan yang tenang dan berwarna hijau sepanjang mata memandang.
            </p>
          </div>

          <p className="-mt-4 text-[#5d6a61] leading-relaxed">
            Berawal dari inisiatif pemuda Desa Panembangan, kini Sukan River Tubing menjadi salah satu destinasi favorit di kaki lereng Slamet. Dengan perlengkapan standar keamanan dan pemandu lokal yang hafal setiap belokan sungai, petualangan Anda dijamin aman untuk semua usia.
          </p>

          <ul className="mt-6 space-y-3">
            {points.map((p, idx) => {
              const Icon = p.icon;
              return (
                <li key={idx} className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#247844]/10">
                    <Icon className="h-4.5 w-4.5 text-[#247844]" />
                  </span>
                  <span className="pt-1.5 text-sm font-medium text-[#18251c]">{p.text}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
