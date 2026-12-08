import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import HeroSection from '../components/sections/HeroSection';
import AboutSection from '../components/sections/AboutSection';
import ExperienceSection from '../components/sections/ExperienceSection';
import PackagesSection from '../components/sections/PackagesSection';
import ScheduleSection from '../components/sections/ScheduleSection';
import GroupingSection from '../components/sections/GroupingSection';
import ReservationStepsSection from '../components/sections/ReservationStepsSection';
import PaymentSection from '../components/sections/PaymentSection';
import FAQSection from '../components/sections/FAQSection';
import CTASection from '../components/sections/CTASection';

export default function LandingPage({ onOpenBooking, settings, stats }) {
  const location = useLocation();

  useEffect(() => {
    const scrollTo = location.state?.scrollTo;
    if (scrollTo) {
      setTimeout(() => {
        if (scrollTo === 'beranda') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(scrollTo)?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
    }
  }, [location.state]);

  return (
    <div className="flex flex-col">
      {/* B. Hero Section */}
      <HeroSection onOpenBooking={onOpenBooking} settings={settings} stats={stats} />

      {/* C. Tentang Kami */}
      <AboutSection />

      {/* D. Pengalaman (Galeri Foto) */}
      <ExperienceSection />

      {/* E. Paket dan Tiket */}
      <PackagesSection onOpenBooking={onOpenBooking} settings={settings} />

      {/* F. Jadwal Terdekat */}
      <ScheduleSection onOpenBooking={onOpenBooking} />

      {/* G. Sistem Keberangkatan */}
      <GroupingSection settings={settings} />

      {/* H. Cara Reservasi */}
      <ReservationStepsSection />

      {/* I. Cara Pembayaran */}
      <PaymentSection settings={settings} />

      {/* J. FAQ */}
      <FAQSection settings={settings} />

      {/* K. Call to Action */}
      <CTASection onOpenBooking={onOpenBooking} />
    </div>
  );
}
