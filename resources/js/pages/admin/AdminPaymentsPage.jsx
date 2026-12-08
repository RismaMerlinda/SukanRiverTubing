import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import { CheckCircle, X, Eye, RefreshCw } from 'lucide-react';

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');

  // Detail & COD Verification Modals
  const [detailPayment, setDetailPayment] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [recordAmount, setRecordAmount] = useState('');
  const [recordType, setRecordType] = useState('PELUNASAN');
  const [recordNote, setRecordNote] = useState('');
  const [retryingLogId, setRetryingLogId] = useState(null);

  const loadPayments = useCallback(async (page = 1, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await AdminService.getPayments({
        page,
        status: statusFilter || undefined,
        method: methodFilter || undefined,
      });
      if (res.data?.success) {
        setPayments(res.data.data);
        setMeta(res.data.meta);
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, methodFilter]);

  useEffect(() => {
    loadPayments(1);
  }, [loadPayments]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired'],
    () => {
      loadPayments(meta.current_page, true);
    }
  );

  const handleOpenRecord = (payment) => {
    setSelectedPayment(payment);
    setRecordAmount(payment.remaining_amount);
    setRecordType('PELUNASAN');
    setRecordNote('Diterima tunai di loket Panembangan');
  };

  const handleVerifyCodQuick = async (payment) => {
    if (!window.confirm(`Verifikasi pembayaran COD untuk ${payment.reservation?.reservation_code} sebesar Rp ${Number(payment.remaining_amount).toLocaleString('id-ID')} sebagai LUNAS?`)) {
      return;
    }
    try {
      await AdminService.verifyCodPayment(payment.id, 'Pembayaran COD diverifikasi tunai di loket Panembangan.');
      loadPayments(meta.current_page);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memverifikasi pembayaran COD');
    }
  };

  const handleRecordSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPayment || !recordAmount) return;

    try {
      await AdminService.recordPayment(selectedPayment.id, {
        amount: parseInt(recordAmount, 10),
        type: recordType,
        note: recordNote,
      });
      setSelectedPayment(null);
      loadPayments(meta.current_page);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mencatat pembayaran');
    }
  };

  const handleRetryWhatsapp = async (logId) => {
    try {
      setRetryingLogId(logId);
      const res = await AdminService.retryNotification(logId);
      alert(res.data?.message || 'Notifikasi WhatsApp diproses ulang.');
      loadPayments(meta.current_page, true);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengirim ulang WhatsApp.');
    } finally {
      setRetryingLogId(null);
    }
  };

  const renderWaStatus = (logs) => {
    if (!logs || logs.length === 0) {
      return <span className="text-[10px] text-[#5d6a61]">-</span>;
    }
    const latest = logs[logs.length - 1];
    return (
      <div className="flex items-center gap-1.5">
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
          latest.delivery_status === 'SENT'
            ? 'bg-emerald-100 text-emerald-800'
            : latest.delivery_status === 'MOCK_SENT'
            ? 'bg-sky-100 text-sky-800'
            : 'bg-rose-100 text-rose-800'
        }`}>
          {latest.delivery_status === 'SENT'
            ? 'Terkirim'
            : latest.delivery_status === 'MOCK_SENT'
            ? 'Simulasi'
            : 'Gagal'}
        </span>
        {latest.delivery_status === 'FAILED' && (
          <button
            type="button"
            onClick={() => handleRetryWhatsapp(latest.id)}
            disabled={retryingLogId === latest.id}
            title="Kirim Ulang WhatsApp"
            className="p-1 text-[#247844] hover:bg-[#e5f2ea] rounded cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${retryingLogId === latest.id ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Verifikasi &amp; Rekap Pembayaran</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">Pantau transaksi Midtrans (QRIS, VA, E-Wallet), verifikasi COD di lokasi, dan log WhatsApp secara realtime</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="text-sm rounded-xl border border-[#dce4dd] px-3.5 py-2.5 bg-white text-[#18251c]"
          >
            <option value="">Semua Metode</option>
            <option value="MIDTRANS">Midtrans Online</option>
            <option value="ONSITE">Bayar di Lokasi (COD)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-sm rounded-xl border border-[#dce4dd] px-3.5 py-2.5 bg-white text-[#18251c]"
          >
            <option value="">Semua Status</option>
            <option value="PAID">Lunas (PAID)</option>
            <option value="PENDING">Pending Midtrans</option>
            <option value="UNPAID">Belum Bayar (COD)</option>
            <option value="FAILED">Gagal (FAILED)</option>
            <option value="EXPIRED">Kedaluwarsa (EXPIRED)</option>
            <option value="CANCELLED">Dibatalkan (CANCELLED)</option>
            <option value="REFUNDED">Refund</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kode / Order ID</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Pemesan &amp; WA</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Metode</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Total</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status Bayar</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status WA</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat data pembayaran...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Belum ada data transaksi.
                  </td>
                </tr>
              ) : (
                payments.map((p) => {
                  const tx = p.reservation?.latest_transaction;
                  const isCodUnpaid = (p.payment_method === 'ONSITE' || p.payment_method === 'COD') && p.payment_status !== 'PAID';

                  return (
                    <tr key={p.id} className="hover:bg-[#fcfefc]">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#247844]">{p.reservation?.reservation_code}</div>
                        <div className="font-mono text-[10px] text-[#5d6a61]">{p.order_id || tx?.order_id || p.transaction_code}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-[#18251c]">{p.reservation?.name}</div>
                        <div className="text-xs text-[#5d6a61]">{p.reservation?.phone} · {p.reservation?.participant_count} org</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#5d6a61] font-medium whitespace-nowrap">
                        <div>{p.payment_method === 'ONSITE' || p.payment_method === 'COD' ? 'Bayar di Lokasi (COD)' : 'Midtrans Online'}</div>
                        {p.payment_type && (
                          <div className="text-[11px] text-[#247844] font-semibold">{p.payment_type.toUpperCase()}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#18251c] whitespace-nowrap">
                        <div>Rp {Number(p.total_amount).toLocaleString('id-ID')}</div>
                        <div className="text-xs font-normal text-[#5d6a61]">
                          Dibayar: Rp {Number(p.amount_paid).toLocaleString('id-ID')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          p.payment_status === 'PAID'
                            ? 'bg-[#e5f2ea] text-[#247844]'
                            : ['PENDING', 'UNPAID'].includes(p.payment_status)
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-[#e40014]'
                        }`}>
                          {p.payment_status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderWaStatus(p.reservation?.notification_logs)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailPayment(p)}
                            className="p-1.5 rounded-lg border border-[#dce4dd] text-[#5d6a61] hover:text-[#18251c] hover:bg-[#ecf2ed] cursor-pointer"
                            title="Detail Transaksi"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {isCodUnpaid && (
                            <button
                              type="button"
                              onClick={() => handleVerifyCodQuick(p)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#247844] text-white rounded-lg text-xs font-semibold hover:bg-[#1e663a] cursor-pointer"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Verifikasi COD</span>
                            </button>
                          )}

                          {!isCodUnpaid && p.payment_status !== 'PAID' && (
                            <button
                              type="button"
                              onClick={() => handleOpenRecord(p)}
                              className="px-3 py-1.5 border border-[#247844] text-[#247844] rounded-lg text-xs font-semibold hover:bg-[#e5f2ea] cursor-pointer"
                            >
                              Catat Manual
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {detailPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden text-xs">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">Detail Transaksi Pembayaran</h3>
              <button onClick={() => setDetailPayment(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-3">
              <div className="grid grid-cols-2 gap-3 p-3.5 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                <div>
                  <span className="text-[#5d6a61]">Kode Reservasi</span>
                  <p className="font-mono font-bold text-[#247844]">{detailPayment.reservation?.reservation_code}</p>
                </div>
                <div>
                  <span className="text-[#5d6a61]">Midtrans Order ID</span>
                  <p className="font-mono font-semibold text-[#18251c]">{detailPayment.order_id || '-'}</p>
                </div>
                <div>
                  <span className="text-[#5d6a61]">Transaction ID</span>
                  <p className="font-mono text-[#18251c] break-all">{detailPayment.transaction_id || detailPayment.reservation?.latest_transaction?.transaction_id || '-'}</p>
                </div>
                <div>
                  <span className="text-[#5d6a61]">Status Reservasi</span>
                  <p className="font-semibold text-[#18251c]">{detailPayment.reservation?.reservation_status}</p>
                </div>
                <div>
                  <span className="text-[#5d6a61]">Pemesan</span>
                  <p className="font-semibold text-[#18251c]">{detailPayment.reservation?.name} ({detailPayment.reservation?.participant_count} org)</p>
                </div>
                <div>
                  <span className="text-[#5d6a61]">WhatsApp</span>
                  <p className="text-[#18251c]">{detailPayment.reservation?.phone}</p>
                </div>
                <div>
                  <span className="text-[#5d6a61]">Waktu Transaksi</span>
                  <p className="text-[#18251c]">{new Date(detailPayment.created_at).toLocaleString('id-ID')}</p>
                </div>
                <div>
                  <span className="text-[#5d6a61]">Waktu Lunas</span>
                  <p className="text-[#18251c]">{detailPayment.paid_at ? new Date(detailPayment.paid_at).toLocaleString('id-ID') : '-'}</p>
                </div>
              </div>

              {(detailPayment.reservation?.notification_logs || []).length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-[#18251c]">Log Notifikasi WhatsApp</h4>
                  {detailPayment.reservation.notification_logs.map((log) => (
                    <div key={log.id} className="p-2.5 rounded-lg border border-[#dce4dd] flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold">{log.notification_type}</span> → {log.recipient}
                        <div className="text-[10px] text-[#5d6a61]">{log.error_message || `ID: ${log.provider_message_id || '-'}`}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#e5f2ea] text-[#247844]">
                        {log.delivery_status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => setDetailPayment(null)} className="px-4 py-1.5 bg-[#247844] text-white rounded-lg font-semibold cursor-pointer">
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Manual Payment Modal */}
      {selectedPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden text-xs">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">Catat Pembayaran / Pelunasan</h3>
              <button onClick={() => setSelectedPayment(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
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
                <label className="block font-semibold mb-1">Catatan Transaksi (Kasir / Referensi)</label>
                <input
                  type="text"
                  value={recordNote}
                  onChange={(e) => setRecordNote(e.target.value)}
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSelectedPayment(null)} className="px-3 py-1.5 border rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-[#247844] text-white rounded-lg font-semibold cursor-pointer">Simpan Pembayaran</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
