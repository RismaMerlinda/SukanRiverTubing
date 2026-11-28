import React, { useState } from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import ReservationModal from '../components/ReservationModal';

export default function PublicLayout({ children }) {
  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedScheduleId, setSelectedScheduleId] = useState(null);

  const handleOpenBooking = (scheduleId = null) => {
    setSelectedScheduleId(scheduleId);
    setBookingOpen(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#fcfefc] text-[#18251c]">
      <Navbar onOpenBooking={() => handleOpenBooking()} />
      <main className="flex-1">
        {React.cloneElement(children, { onOpenBooking: handleOpenBooking })}
      </main>
      <Footer onOpenBooking={() => handleOpenBooking()} />
      <ReservationModal
        isOpen={bookingOpen}
        onClose={() => setBookingOpen(false)}
        preselectedScheduleId={selectedScheduleId}
      />
    </div>
  );
}
