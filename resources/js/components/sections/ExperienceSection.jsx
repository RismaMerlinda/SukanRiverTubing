import React from 'react';

export default function ExperienceSection() {
  const images = [
    {
      src: '/images/gallery-1.jpg',
      alt: 'Persiapan sebelum keberangkatan',
      className: 'h-64 md:h-[432px]',
    },
    {
      src: '/images/gallery-2.jpg',
      alt: 'Menyusuri arus Sungai Sukan',
      className: 'h-48 md:h-52',
    },
    {
      src: '/images/gallery-3.jpg',
      alt: 'Suasana alam sepanjang sungai',
      className: 'h-48 md:h-52',
    },
    {
      src: '/images/gallery-4.jpg',
      alt: 'Kegembiraan peserta river tubing',
      className: 'h-48 md:h-52',
    },
    {
      src: '/images/river-2.jpg',
      alt: 'Kejernihan air Sungai Sukan',
      className: 'h-48 md:h-52',
    },
    {
      src: '/images/gallery-5.jpg',
      alt: 'Kebersamaan peserta di sungai',
      className: 'h-48 md:h-52',
    },
  ];

  return (
    <section className="bg-[oklch(0.975_0.006_150)] py-20">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="mb-10 mx-auto max-w-2xl text-center">
          <p className="mb-2 text-sm font-bold uppercase tracking-widest text-[#247844]">Pengalaman</p>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#18251c] sm:text-3xl">
            Serunya Menyusuri Arus Sungai Sukan
          </h2>
          <p className="mt-3 text-[#5d6a61]">
            Rasakan sensasi mengapung bersama arus sungai yang menenangkan, ditemani pemandangan hutan dan sawah yang hijau.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {images.map((img, idx) => (
            <div
              key={idx}
              className={`group relative overflow-hidden rounded-2xl shadow-md ${
                idx === 0 ? 'col-span-2 md:col-span-1 md:row-span-2 md:h-full' : ''
              }`}
            >
              <img
                src={img.src}
                alt={img.alt}
                loading="lazy"
                className={`w-full object-cover transition-transform duration-500 group-hover:scale-105 ${img.className}`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100"></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
