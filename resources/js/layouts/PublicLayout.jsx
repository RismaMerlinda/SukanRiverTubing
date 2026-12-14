import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import ReservationModal from '../components/ReservationModal';
import { PublicService } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';

export default function PublicLayout({ children }) {
  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedScheduleId, setSelectedScheduleId] = useState(null);
  const [publicData, setPublicData] = useState({
    settings: null,
    stats: null,
  });

  const loadPublicSummary = useCallback(async () => {
    try {
      const res = await PublicService.getPublicSummary();
      if (res.data?.success && res.data.data) {
        setPublicData({
          settings: res.data.data.settings || {},
          stats: res.data.data.stats || {},
        });
      }
    } catch {
      // keep existing state on transient error
    }
  }, []);

  useEffect(() => {
    loadPublicSummary();
  }, [loadPublicSummary]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired', 'schedule.capacity.updated'],
    () => {
      loadPublicSummary();
    }
  );

  const handleOpenBooking = (scheduleId = null) => {
    setSelectedScheduleId(scheduleId);
    setBookingOpen(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#fcfefc] text-[#18251c]">
      <Navbar onOpenBooking={() => handleOpenBooking()} />
      <main className="flex-1">
        {React.cloneElement(children, {
          onOpenBooking: handleOpenBooking,
          settings: publicData.settings,
          stats: publicData.stats,
        })}
      </main>
      <Footer onOpenBooking={() => handleOpenBooking()} settings={publicData.settings} />
      <ReservationModal
        isOpen={bookingOpen}
        onClose={() => setBookingOpen(false)}
        preselectedScheduleId={selectedScheduleId}
        settings={publicData.settings}
        onReservationSuccess={loadPublicSummary}
      />
    </div>
  );
}
