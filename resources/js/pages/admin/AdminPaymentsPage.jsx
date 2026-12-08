import React, { useState, useEffect } from 'react';
import { AdminService } from '../../services/api';
import { CreditCard, CheckCircle, Plus, X, Search } from 'lucide-react';

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  // Payment Recording Modal
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [recordAmount, setRecordAmount] = useState('');
  const [recordType, setRecordType] = useState('PELUNASAN');
  const [recordNote, setRecordNote] = useState('');

  useEffect(() => {
    loadPayments();
  }, [statusFilter]);

  const loadPayments = async (page = 1) => {
    try {
      setLoading(true);
      const res = await AdminService.getPayments({
        page,
        status: statusFilter || undefined,
      });
      if (res.data?.success) {
        setPayments(res.data.data);
        setMeta(res.data.meta);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleOpenRecord = (payment) => {
    setSelectedPayment(payment);
    setRecordAmount(payment.remaining_amount);
    setRecordType('PELUNASAN');
    setRecordNote('');
  };

  const handleRecordSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPayment || !recordAmount) return;

    try {
      await AdminService.recordPayment(selectedPayment.id, {
        amount: parseInt(recordAmount),
        type: recordType,
        note: recordNote,
      });
      setSelectedPayment(null);
      loadPayments(meta.current_page);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mencatat pembayaran');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Verifikasi & Rekap Pembayaran</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">Kelola verifikasi transfer bank dan pembayaran tunai di lokasi (onsite)</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm rounded-xl border border-[#dce4dd] px-3.5 py-2.5 bg-white text-[#18251c]"
        >
          <option value="">Semua Status</option>
          <option value="PAID">Lunas (PAID)</option>
          <option value="UNPAID">Belum Bayar (UNPAID)</option>
          <option value="PARTIAL">Sebagian (PARTIAL)</option>
        </select>
      </div>

      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kode Reservasi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Pemesan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Metode</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Total Tagihan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Sudah Dibayar</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Sisa Tagihan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat data pembayaran...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-10 text-center text-sm text-[#5d6a61]">
                    Belum ada data transaksi.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#247844] whitespace-nowrap">
                      {p.reservation?.reservation_code}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                      {p.reservation?.name}
                    </td>
                    <td className="py-3.5 px-4 text-[#5d6a61] font-medium whitespace-nowrap">
                      {p.payment_method === 'FULL_PAYMENT' ? 'Transfer Lunas' : p.payment_method === 'ONSITE' ? 'Bayar di Lokasi' : 'Lainnya'}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#18251c] whitespace-nowrap">
                      Rp {Number(p.total_amount).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#247844] whitespace-nowrap">
                      Rp {Number(p.amount_paid).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#e40014] whitespace-nowrap">
                      Rp {Number(p.remaining_amount).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        p.payment_status === 'PAID'
                          ? 'bg-[#e5f2ea] text-[#247844]'
                          : p.payment_status === 'PARTIAL'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-[#e40014]'
                      }`}>
                        {p.payment_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {p.payment_status !== 'PAID' && (
                        <button
                          onClick={() => handleOpenRecord(p)}
                          className="px-3.5 py-1.5 bg-[#247844] text-white rounded-lg text-xs font-semibold hover:bg-[#1e663a] transition-all cursor-pointer"
                        >
                          Catat Pembayaran
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Modal */}
      {selectedPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden text-xs">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">Catat Pembayaran / Pelunasan</h3>
              <button onClick={() => setSelectedPayment(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleRecordSubmit} className="p-6 space-y-3">
              <div className="p-3 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                <span className="text-[#5d6a61]">Kode Reservasi:</span>
                <p className="font-mono font-bold text-[#247844]">{selectedPayment.reservation?.reservation_code}</p>
                <div className="flex justify-between mt-2 pt-2 border-t border-[#dce4dd]">
                  <span>Total Tagihan: <strong>Rp {Number(selectedPayment.total_amount).toLocaleString('id-ID')}</strong></span>
                  <span className="text-[#e40014]">Sisa: <strong>Rp {Number(selectedPayment.remaining_amount).toLocaleString('id-ID')}</strong></span>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Jumlah Nominal yang Diterima (Rp) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  max={selectedPayment.remaining_amount}
                  value={recordAmount}
                  onChange={(e) => setRecordAmount(e.target.value)}
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Jenis Pembayaran</label>
                <select
                  value={recordType}
                  onChange={(e) => setRecordType(e.target.value)}
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                >
                  <option value="PELUNASAN">Pelunasan</option>
                  <option value="FULL">Pembayaran Penuh</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan Transaksi (No. Rekening / Kasir)</label>
                <input
                  type="text"
                  value={recordNote}
                  onChange={(e) => setRecordNote(e.target.value)}
                  placeholder="Contoh: Diterima tunai di loket Panembangan"
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSelectedPayment(null)} className="px-3 py-1.5 border rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-[#247844] text-white rounded-lg font-semibold">Simpan Pembayaran</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
