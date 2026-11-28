import React, { useState, useEffect } from 'react';
import { AdminService } from '../../services/api';
import { Calendar, Plus, Trash2, Edit2, Clock, Users, X } from 'lucide-react';

export default function AdminSchedulesPage() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: '08:00',
    capacity: 7,
    status: 'AKTIF',
  });

  useEffect(() => {
    loadSchedules();
  }, []);

  const loadSchedules = async () => {
    try {
      setLoading(true);
      const res = await AdminService.getSchedules();
      if (res.data?.success) {
        setSchedules(res.data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-[#18251c]">Kelola Jadwal & Kuota</h2>
          <p className="text-xs text-[#5d6a61]">Atur tanggal, jam slot, dan kapasitas harian river tubing</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#247844] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1e663a] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Slot Jadwal</span>
        </button>
      </div>

      {/* Schedules List */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#fcfefc] text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3 px-4 font-semibold">Tanggal</th>
                <th className="py-3 px-4 font-semibold">Jam Sesi</th>
                <th className="py-3 px-4 font-semibold">Kapasitas</th>
                <th className="py-3 px-4 font-semibold">Terisi</th>
                <th className="py-3 px-4 font-semibold">Sisa Slot</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-xs text-[#5d6a61]">
                    Memuat data jadwal...
                  </td>
                </tr>
              ) : schedules.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-xs text-[#5d6a61]">
                    Belum ada jadwal.
                  </td>
                </tr>
              ) : (
                schedules.map((s) => (
                  <tr key={s.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3 px-4 font-semibold text-[#18251c] flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#247844]" />
                      {s.date}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#18251c]">{s.time} WIB</td>
                    <td className="py-3 px-4 font-medium text-[#5d6a61]">{s.capacity} Peserta</td>
                    <td className="py-3 px-4 font-bold text-[#247844]">{s.booked} Org</td>
                    <td className="py-3 px-4 font-bold text-[#18251c]">{s.available} Slot</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.is_full
                          ? 'bg-red-100 text-[#e40014]'
                          : 'bg-[#e5f2ea] text-[#247844]'
                      }`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-1 rounded text-[#e40014] hover:bg-red-50"
                        title="Hapus Slot"
                      >
                        <Trash2 className="w-4 h-4" />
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
    </div>
  );
}
