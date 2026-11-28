import React from 'react';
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

export default function LandingPage({ onOpenBooking }) {
  return (
    <div className="flex flex-col">
      {/* B. Hero Section */}
      <HeroSection onOpenBooking={onOpenBooking} />

      {/* C. Tentang Kami */}
      <AboutSection />

      {/* D. Pengalaman (Galeri Foto) */}
      <ExperienceSection />

      {/* E. Paket dan Tiket */}
      <PackagesSection onOpenBooking={onOpenBooking} />

      {/* F. Jadwal Terdekat */}
      <ScheduleSection onOpenBooking={onOpenBooking} />

      {/* G. Sistem Keberangkatan */}
      <GroupingSection />

      {/* H. Cara Reservasi */}
      <ReservationStepsSection />

      {/* I. Cara Pembayaran */}
      <PaymentSection />

      {/* J. FAQ */}
      <FAQSection />

      {/* K. Call to Action */}
      <CTASection onOpenBooking={onOpenBooking} />
    </div>
  );
}
