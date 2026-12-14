import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import { Users2, Plus, UserPlus, Compass, CheckCircle, Clock, ShieldAlert, X } from 'lucide-react';

export default function AdminGroupingPage() {
  const [groups, setGroups] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [guides, setGuides] = useState([]);
  const [unassignedReservations, setUnassignedReservations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [selectedScheduleId, setSelectedScheduleId] = useState('');

  const [showAddMember, setShowAddMember] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState(null);
  const [selectedReservationId, setSelectedReservationId] = useState('');

  const [showAssignGuide, setShowAssignGuide] = useState(false);
  const [selectedGuideId, setSelectedGuideId] = useState('');

  const loadAll = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [groupsRes, schedRes, guidesRes, resRes] = await Promise.all([
        AdminService.getGroups(),
        AdminService.getSchedules(),
        AdminService.getGuides(),
        AdminService.getReservations({ status: 'TERKONFIRMASI', per_page: 100 }),
      ]);

      if (groupsRes.data?.success) setGroups(groupsRes.data.data);
      if (schedRes.data?.success) setSchedules(schedRes.data.data);
      if (guidesRes.data?.success) setGuides(guidesRes.data.data);
      if (resRes.data?.success) {
        setUnassignedReservations(
          resRes.data.data.filter(r => !r.group_member)
        );
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtime(
    ['reservation.confirmed', 'payment.updated', 'schedule.capacity.updated', 'reservation.cancelled'],
    () => {
      loadAll(true);
    }
  );

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!selectedScheduleId) return;
    try {
      await AdminService.createGroup(selectedScheduleId);
      setShowCreateGroup(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal membuat grup');
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!activeGroupId || !selectedReservationId) return;
    try {
      await AdminService.addGroupMember(activeGroupId, selectedReservationId);
      setShowAddMember(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menambahkan peserta ke grup');
    }
  };

  const handleAssignGuide = async (e) => {
    e.preventDefault();
    const group = groups.find(g => g.id === activeGroupId);
    if (!group || !selectedGuideId) return;

    try {
      await AdminService.assignGuide({
        guide_id: selectedGuideId,
        group_id: group.id,
        schedule_id: group.schedule_id,
        assignment_date: group.schedule?.date || new Date().toISOString().split('T')[0],
        start_time: group.schedule?.time || '08:30',
        participant_count: group.total_participants || 7,
      });
      setShowAssignGuide(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menugaskan pemandu');
    }
  };

  const handleUpdateStatus = async (groupId, status) => {
    try {
      await AdminService.updateGroupStatus(groupId, { progress_status: status });
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengubah status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Pengelompokan & Kloter Tubing</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">
            Kelola kloter pengarungan, penggabungan peserta (~7 orang per kloter), dan penugasan pemandu
          </p>
        </div>
        <button
          onClick={() => setShowCreateGroup(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#247844] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1e663a] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Kloter Baru</span>
        </button>
      </div>

      {/* Groups Grid */}
      {loading ? (
        <div className="text-center py-16 text-xs text-[#5d6a61]">
          Memuat data pengelompokan...
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-[#dce4dd] bg-white p-8 text-center text-xs text-[#5d6a61]">
          Belum ada grup/kloter tubing yang dibuat. Silakan buat kloter baru untuk jadwal aktif.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groups.map((group) => {
            const hasGuide = group.assignments && group.assignments.length > 0;
            const guideName = hasGuide ? group.assignments[0]?.guide?.name : 'Belum Ditugaskan';

            return (
              <div key={group.id} className="rounded-2xl border border-[#dce4dd] bg-white p-5 shadow-xs space-y-4">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[#dce4dd] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844]">
                      <Users2 className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="font-mono font-bold text-sm text-[#18251c]">{group.group_code}</h3>
                      <p className="text-[11px] text-[#5d6a61]">
                        {group.schedule?.date} ({group.schedule?.time} WIB)
                      </p>
                    </div>
                  </div>
                  <div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      group.progress_status === 'DONE'
                        ? 'bg-blue-100 text-blue-800'
                        : group.progress_status === 'IN_PROGRESS'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-[#e5f2ea] text-[#247844]'
                    }`}>
                      {group.progress_status}
                    </span>
                  </div>
                </div>

                {/* Details & Pemandu */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                    <span className="text-[#5d6a61] block text-[11px]">Total Peserta:</span>
                    <span className="text-base font-extrabold text-[#247844]">
                      {group.total_participants} Orang
                    </span>
                    <span className="text-[10px] text-[#5d6a61] block">Standar ideal ~7 org</span>
                  </div>
                  <div className="p-2.5 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                    <span className="text-[#5d6a61] block text-[11px]">River Guide:</span>
                    <span className="text-xs font-bold text-[#18251c] block truncate">{guideName}</span>
                    {!hasGuide && (
                      <button
                        onClick={() => {
                          setActiveGroupId(group.id);
                          setShowAssignGuide(true);
                        }}
                        className="text-[10px] text-[#247844] font-semibold hover:underline mt-1 block"
                      >
                        + Tugaskan Guide
                      </button>
                    )}
                  </div>
                </div>

                {/* Members list */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#18251c]">Rombongan di Kloter Ini:</span>
                    <button
                      onClick={() => {
                        setActiveGroupId(group.id);
                        setShowAddMember(true);
                      }}
                      className="text-xs text-[#247844] font-semibold hover:underline"
                    >
                      + Tambah Peserta
                    </button>
                  </div>
                  {group.members && group.members.length > 0 ? (
                    <div className="space-y-1">
                      {group.members.map((m) => (
                        <div key={m.id} className="p-2 bg-[#f4f7f4] rounded-lg text-xs flex justify-between items-center">
                          <div>
                            <span className="font-semibold text-[#18251c]">{m.reservation?.name}</span>
                            <span className="text-[10px] text-[#5d6a61] block">{m.reservation?.reservation_code}</span>
                          </div>
                          <span className="font-bold text-[#247844]">{m.participant_count} Org</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 text-center text-[11px] text-[#5d6a61] bg-[#fcfefc] rounded-lg border border-dashed border-[#dce4dd]">
                      Belum ada anggota rombongan yang dimasukkan.
                    </div>
                  )}
                </div>

                {/* Action status buttons */}
                <div className="pt-2 border-t border-[#dce4dd] flex items-center justify-between text-xs">
                  <span className="text-[#5d6a61] text-[11px]">Ubah Status Kloter:</span>
                  <div className="flex items-center gap-1.5">
                    {group.progress_status === 'NEW' && (
                      <button
                        onClick={() => handleUpdateStatus(group.id, 'IN_PROGRESS')}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-semibold text-[10px]"
                      >
                        Mulai Pengarungan
                      </button>
                    )}
                    {group.progress_status === 'IN_PROGRESS' && (
                      <button
                        onClick={() => handleUpdateStatus(group.id, 'DONE')}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold text-[10px]"
                      >
                        Selesai Sampai Finish
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Buat Kloter */}
      {showCreateGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl space-y-4 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-[#18251c]">Buat Kloter Tubing Baru</h3>
              <button onClick={() => setShowCreateGroup(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateGroup} className="space-y-4">
              <div>
                <label className="block font-semibold mb-1">Pilih Jadwal Slot</label>
                <select
                  value={selectedScheduleId}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                  required
                  className="w-full text-xs rounded-xl border border-[#dce4dd] p-2"
                >
                  <option value="">-- Pilih Jadwal --</option>
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.date} ({s.time} WIB)
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreateGroup(false)} className="px-3 py-1.5 border rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-[#247844] text-white rounded-lg font-semibold">Buat Kloter</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Peserta ke Grup */}
      {showAddMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl space-y-4 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-[#18251c]">Masukkan Reservasi ke Kloter</h3>
              <button onClick={() => setShowAddMember(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAddMember} className="space-y-4">
              <div>
                <label className="block font-semibold mb-1">Pilih Reservasi Menunggu Pengelompokan</label>
                <select
                  value={selectedReservationId}
                  onChange={(e) => setSelectedReservationId(e.target.value)}
                  required
                  className="w-full text-xs rounded-xl border border-[#dce4dd] p-2"
                >
                  <option value="">-- Pilih Reservasi --</option>
                  {unassignedReservations
                    .filter((r) => {
                      const activeGroup = groups.find(g => g.id === activeGroupId);
                      return !activeGroup || r.schedule_id === activeGroup.schedule_id;
                    })
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.reservation_code} — {r.name} ({r.participant_count} orang)
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddMember(false)} className="px-3 py-1.5 border rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-[#247844] text-white rounded-lg font-semibold">Masukkan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tugaskan Guide */}
      {showAssignGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl space-y-4 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-[#18251c]">Tugaskan River Guide ke Kloter</h3>
              <button onClick={() => setShowAssignGuide(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAssignGuide} className="space-y-4">
              <div>
                <label className="block font-semibold mb-1">Pilih Pemandu</label>
                <select
                  value={selectedGuideId}
                  onChange={(e) => setSelectedGuideId(e.target.value)}
                  required
                  className="w-full text-xs rounded-xl border border-[#dce4dd] p-2"
                >
                  <option value="">-- Pilih Pemandu --</option>
                  {guides.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.guide_code} - {g.name} ({g.status}) — Tarif: Rp {Number(g.rate).toLocaleString('id-ID')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAssignGuide(false)} className="px-3 py-1.5 border rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-[#247844] text-white rounded-lg font-semibold">Tugaskan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
