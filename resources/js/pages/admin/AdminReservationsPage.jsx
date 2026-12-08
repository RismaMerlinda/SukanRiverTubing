import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import { Search, Filter, CheckCircle, XCircle, Users, RefreshCw } from 'lucide-react';

export default function AdminReservationsPage() {
  const [reservations, setReservations] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedRes, setSelectedRes] = useState(null);
  const [actualCount, setActualCount] = useState('');

  const loadReservations = useCallback(async (page = 1, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await AdminService.getReservations({
        page,
        status: statusFilter || undefined,
        search: search || undefined,
      });
      if (res.data?.success) {
        setReservations(res.data.data);
        setMeta(res.data.meta);
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadReservations(1);
  }, [statusFilter]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired', 'schedule.capacity.updated'],
    () => {
      loadReservations(meta.current_page, true);
    }
  );

  const handleSearch = (e) => {
    e.preventDefault();
    loadReservations(1);
  };

  const handleUpdateStatus = async (id, newStatus) => {
    try {
      await AdminService.updateReservationStatus(id, newStatus);
      loadReservations(meta.current_page);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengubah status');
    }
  };

  const handleSaveActualCount = async (id) => {
    if (!actualCount) return;
    try {
      const res = reservations.find(r => r.id === id);
      await AdminService.updateReservationStatus(id, res.reservation_status, parseInt(actualCount));
      setSelectedRes(null);
      setActualCount('');
      loadReservations(meta.current_page);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menyimpan');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Kelola Reservasi</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">Daftar seluruh data reservasi wisatawan Sukan River Tubing</p>
        </div>
        <div className="text-sm font-semibold text-[#247844] bg-[#e5f2ea] px-4 py-2 rounded-xl whitespace-nowrap">
          Total: {meta.total} Reservasi
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white p-4 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <form onSubmit={handleSearch} className="relative w-full sm:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5d6a61]" />
          <input
            type="text"
            placeholder="Cari kode, nama, nomor telepon..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#dce4dd] focus:outline-none focus:ring-2 focus:ring-[#247844]"
          />
        </form>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <span className="text-sm text-[#5d6a61] flex items-center gap-1.5 whitespace-nowrap">
            <Filter className="w-4 h-4" /> Filter:
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-sm rounded-xl border border-[#dce4dd] px-3.5 py-2.5 bg-white text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
          >
            <option value="">Semua Status</option>
            <option value="MENUNGGU_PEMBAYARAN">Menunggu Pembayaran</option>
            <option value="TERKONFIRMASI">Terkonfirmasi</option>
            <option value="SELESAI">Selesai</option>
            <option value="BATAL">Batal</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kode Reservasi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Nama & Kontak</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Jadwal</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Peserta</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Biaya</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Pengelompokan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status Reservasi</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat data reservasi...
                  </td>
                </tr>
              ) : reservations.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-10 text-center text-sm text-[#5d6a61]">
                    Tidak ada reservasi ditemukan.
                  </td>
                </tr>
              ) : (
                reservations.map((res) => (
                  <tr key={res.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#247844] whitespace-nowrap">
                      {res.reservation_code}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#18251c]">{res.name}</div>
                      <div className="text-xs text-[#5d6a61]">{res.phone}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#18251c]">{res.schedule?.date || '-'}</div>
                      <div className="text-xs text-[#5d6a61]">{res.schedule?.time} WIB</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#18251c]">{res.participant_count} Org</div>
                      {res.actual_participant_count !== null && (
                        <div className="text-xs text-teal-600">Aktual: {res.actual_participant_count} org</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                      Rp {Number(res.total_price).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#e5f2ea] text-[#247844]">
                        {res.grouping_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        res.reservation_status === 'TERKONFIRMASI'
                          ? 'bg-[#e5f2ea] text-[#247844]'
                          : res.reservation_status === 'MENUNGGU_PEMBAYARAN'
                          ? 'bg-amber-100 text-amber-800'
                          : res.reservation_status === 'SELESAI'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-red-100 text-[#e40014]'
                      }`}>
                        {res.reservation_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {res.reservation_status === 'MENUNGGU_PEMBAYARAN' && (
                          <button
                            onClick={() => handleUpdateStatus(res.id, 'TERKONFIRMASI')}
                            title="Konfirmasi Reservasi"
                            className="p-1.5 rounded-lg text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                          >
                            <CheckCircle className="w-4.5 h-4.5" />
                          </button>
                        )}
                        {res.reservation_status === 'TERKONFIRMASI' && (
                          <button
                            onClick={() => handleUpdateStatus(res.id, 'SELESAI')}
                            title="Tandai Selesai Pengarungan"
                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                          >
                            <CheckCircle className="w-4.5 h-4.5" />
                          </button>
                        )}
                        {res.reservation_status !== 'BATAL' && res.reservation_status !== 'SELESAI' && (
                          <button
                            onClick={() => handleUpdateStatus(res.id, 'BATAL')}
                            title="Batalkan Reservasi"
                            className="p-1.5 rounded-lg text-[#e40014] hover:bg-red-50 cursor-pointer"
                          >
                            <XCircle className="w-4.5 h-4.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
