import React, { useState, useEffect } from 'react';
import { AdminService } from '../../services/api';
import { Settings, Save, CheckCircle2, ShieldCheck, MapPin, Phone, Building } from 'lucide-react';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState({
    pricePerPerson: '25000',
    idealGroupSize: '7',
    guideHonorRate: '',
    guideHonorRateMode: 'PER_GUIDE',
    location: 'Desa Panembangan, Kec. Cilongok, Kab. Banyumas',
    whatsapp: '081234567890',
    bankName: 'BCA',
    bankAccount: '0123456789',
    bankHolder: 'Sukan River Tubing',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await AdminService.getSettings();
      if (res.data?.success) {
        setSettings(prev => ({ ...prev, ...res.data.data }));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setSettings(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setSuccessMsg('');
      await AdminService.updateSettings(settings);
      setSuccessMsg('Pengaturan sistem berhasil diperbarui!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menyimpan pengaturan');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-center py-16 text-sm text-[#5d6a61]">Memuat pengaturan sistem...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#18251c]">Pengaturan Sistem</h2>
        <p className="text-sm text-[#5d6a61] mt-0.5">Konfigurasi tarif tiket, ukuran kelompok ideal, informasi rekening, dan kontak CS</p>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-[#e5f2ea] text-[#247844] rounded-xl text-sm font-semibold flex items-center gap-2 border border-[#247844]/20">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs space-y-5 text-sm">
        {/* Tarif & Rombongan */}
        <div className="space-y-3">
          <h3 className="font-bold text-sm text-[#18251c] border-b border-[#dce4dd] pb-2">Tarif Tiket & Kelompok</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">Harga Tiket per Orang (Rp) *</label>
              <input
                type="number"
                name="pricePerPerson"
                value={settings.pricePerPerson}
                onChange={handleChange}
                required
                className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Ukuran Ideal Kloter (Orang) *</label>
              <input
                type="number"
                name="idealGroupSize"
                value={settings.idealGroupSize}
                onChange={handleChange}
                required
                className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block font-semibold mb-1">Tarif Standar Honor Pemandu (Rp)</label>
              <input
                type="number"
                name="guideHonorRate"
                min="0"
                placeholder="Kosongkan jika mengikuti tarif masing-masing pemandu"
                value={settings.guideHonorRate ?? ''}
                onChange={handleChange}
                className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
              />
              <p className="text-[11px] text-[#5d6a61] mt-1">
                Perubahan tarif tidak mengubah nilai historis honor penugasan lama.
              </p>
            </div>
            <div>
              <label className="block font-semibold mb-1">Skema Tarif Penugasan Baru</label>
              <select
                name="guideHonorRateMode"
                value={settings.guideHonorRateMode || 'PER_GUIDE'}
                onChange={handleChange}
                className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c] bg-white"
              >
                <option value="PER_GUIDE">Gunakan Tarif per Pemandu (Data Pemandu)</option>
                <option value="SYSTEM">Gunakan Tarif Standar Sistem untuk Penugasan Baru</option>
              </select>
            </div>
          </div>
        </div>

        {/* Rekening Pembayaran */}
        <div className="space-y-3 pt-2">
          <h3 className="font-bold text-sm text-[#18251c] border-b border-[#dce4dd] pb-2">Rekening Bank untuk Transfer</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Nama Bank</label>
              <input
                type="text"
                name="bankName"
                value={settings.bankName}
                onChange={handleChange}
                className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Nomor Rekening</label>
              <input
                type="text"
                name="bankAccount"
                value={settings.bankAccount}
                onChange={handleChange}
                className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Nama Pemilik Rekening</label>
              <input
                type="text"
                name="bankHolder"
                value={settings.bankHolder}
                onChange={handleChange}
                className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
              />
            </div>
          </div>
        </div>

        {/* Lokasi & Kontak */}
        <div className="space-y-3 pt-2">
          <h3 className="font-bold text-sm text-[#18251c] border-b border-[#dce4dd] pb-2">Kontak & Lokasi Basecamp</h3>
          <div>
            <label className="block font-semibold mb-1">Alamat Lokasi Wisata</label>
            <input
              type="text"
              name="location"
              value={settings.location}
              onChange={handleChange}
              className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Nomor WhatsApp Customer Service</label>
            <input
              type="text"
              name="whatsapp"
              value={settings.whatsapp}
              onChange={handleChange}
              className="w-full rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[#dce4dd] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#247844] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
