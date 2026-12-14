import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import { Calendar, Plus, Trash2, Edit2, Clock, Users, X } from 'lucide-react';

export default function AdminSchedulesPage() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [editForm, setEditForm] = useState({ capacity: 7, status: 'AKTIF' });
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: '08:00',
    capacity: 7,
    status: 'AKTIF',
  });

  const loadSchedules = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await AdminService.getSchedules();
      if (res.data?.success) {
        setSchedules(res.data.data);
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  useRealtime(
    ['schedule.capacity.updated', 'payment.updated', 'reservation.confirmed', 'reservation.expired'],
    () => {
      loadSchedules(true);
    }
  );

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await AdminService.createSchedule(form);
      setShowModal(false);
      loadSchedules();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menambahkan jadwal');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Yakin ingin menghapus slot jadwal ini?')) return;
    try {
      await AdminService.deleteSchedule(id);
      loadSchedules();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menghapus');
    }
  };

  const openEditModal = (s) => {
    setEditingSchedule(s);
    setEditForm({
      capacity: s.capacity ?? 7,
      status: s.status || 'AKTIF',
    });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingSchedule) return;
    try {
      await AdminService.updateSchedule(editingSchedule.id, editForm);
      setEditingSchedule(null);
      loadSchedules();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memperbarui jadwal');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Kelola Jadwal & Kuota</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">Atur tanggal, jam slot, dan kapasitas harian river tubing</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#247844] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1e663a] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Slot Jadwal</span>
        </button>
      </div>

      {/* Schedules List */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Tanggal</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Jam Sesi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kapasitas</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Terisi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Sisa Slot</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat data jadwal...
                  </td>
                </tr>
              ) : schedules.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Belum ada jadwal.
                  </td>
                </tr>
              ) : (
                schedules.map((s) => (
                  <tr key={s.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#247844]" />
                        {s.date}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#18251c] whitespace-nowrap">{s.time} WIB</td>
                    <td className="py-3.5 px-4 font-medium text-[#5d6a61] whitespace-nowrap">{s.capacity} Peserta</td>
                    <td className="py-3.5 px-4 font-bold text-[#247844] whitespace-nowrap">{s.booked} Org</td>
                    <td className="py-3.5 px-4 font-bold text-[#18251c] whitespace-nowrap">{s.available} Slot</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        s.status === 'TIDAK_AKTIF'
                          ? 'bg-gray-100 text-gray-600'
                          : s.is_full
                          ? 'bg-red-100 text-[#e40014]'
                          : 'bg-[#e5f2ea] text-[#247844]'
                      }`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEditModal(s)}
                        className="p-1.5 rounded-lg text-[#247844] hover:bg-[#e5f2ea] cursor-pointer mr-1"
                        title="Edit Kapasitas & Status"
                      >
                        <Edit2 className="w-4.5 h-4.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-1.5 rounded-lg text-[#e40014] hover:bg-red-50 cursor-pointer"
                        title="Hapus Slot"
                      >
                        <Trash2 className="w-4.5 h-4.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah Slot */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">Tambah Slot Jadwal Baru</h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Tanggal</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                  className="w-full text-xs rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Jam Sesi (WIB)</label>
                <select
                  value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                  className="w-full text-xs rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                >
                  <option value="08:00">08:00 WIB</option>
                  <option value="09:00">09:00 WIB</option>
                  <option value="10:00">10:00 WIB</option>
                  <option value="11:00">11:00 WIB</option>
                  <option value="13:00">13:00 WIB</option>
                  <option value="14:00">14:00 WIB</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Kapasitas Maksimal (Maks 7 Orang)</label>
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: Math.min(7, Math.max(1, parseInt(e.target.value) || 7)) })}
                  required
                  className="w-full text-xs rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
                <span className="text-[10px] text-[#5d6a61] mt-0.5 block">Kapasitas standar adalah 7 orang per sesi</span>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3 py-2 rounded-xl border border-[#dce4dd] text-[#5d6a61]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#247844] text-white font-semibold"
                >
                  Simpan Slot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Slot */}
      {editingSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">
                Edit Slot {editingSchedule.date} ({editingSchedule.time} WIB)
              </h3>
              <button onClick={() => setEditingSchedule(null)} className="p-1 text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">
                  Kapasitas Maksimal (Terisi: {editingSchedule.booked || 0} org, Maks 7)
                </label>
                <input
                  type="number"
                  min={Math.max(1, editingSchedule.booked || 0)}
                  max="7"
                  value={editForm.capacity}
                  onChange={(e) => setEditForm({ ...editForm, capacity: Math.min(7, Math.max(1, parseInt(e.target.value, 10) || 1)) })}
                  required
                  className="w-full text-xs rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Status Slot</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full text-xs rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                >
                  <option value="AKTIF">AKTIF</option>
                  <option value="PENUH">PENUH</option>
                  <option value="TIDAK_AKTIF">TIDAK_AKTIF (Tutup Sesi)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSchedule(null)}
                  className="px-3 py-2 rounded-xl border border-[#dce4dd] text-[#5d6a61]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#247844] text-white font-semibold"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
