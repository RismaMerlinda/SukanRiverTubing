import React, { useState, useEffect } from 'react';
import { AdminService } from '../../services/api';
import { Compass, Plus, Trash2, Edit2, Phone, X, CheckCircle } from 'lucide-react';

export default function AdminGuidesPage() {
  const [guides, setGuides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingGuide, setEditingGuide] = useState(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    rate: 100000,
    status: 'TERSEDIA',
    notes: '',
  });

  useEffect(() => {
    loadGuides();
  }, []);

  const loadGuides = async () => {
    try {
      setLoading(true);
      const res = await AdminService.getGuides();
      if (res.data?.success) {
        setGuides(res.data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingGuide(null);
    setForm({ name: '', phone: '', rate: 100000, status: 'TERSEDIA', notes: '' });
    setShowModal(true);
  };

  const handleOpenEdit = (guide) => {
    setEditingGuide(guide);
    setForm({
      name: guide.name,
      phone: guide.phone,
      rate: guide.rate,
      status: guide.status,
      notes: guide.notes || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingGuide) {
        await AdminService.updateGuide(editingGuide.id, form);
      } else {
        await AdminService.createGuide(form);
      }
      setShowModal(false);
      loadGuides();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menyimpan data');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Yakin ingin menghapus data pemandu ini?')) return;
    try {
      await AdminService.deleteGuide(id);
      loadGuides();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menghapus');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Data Pemandu (River Guide)</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">Kelola daftar pemandu lokal rescue dan tarif standar per pengarungan</p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#247844] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1e663a] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Pemandu</span>
        </button>
      </div>

      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kode</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Nama Pemandu</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">No. WhatsApp</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Tarif Standar / Sesi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status Kesiapan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Catatan / Sertifikasi</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat data pemandu...
                  </td>
                </tr>
              ) : guides.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Belum ada data pemandu.
                  </td>
                </tr>
              ) : (
                guides.map((g) => (
                  <tr key={g.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#247844] whitespace-nowrap">{g.guide_code}</td>
                    <td className="py-3.5 px-4 font-bold text-[#18251c] whitespace-nowrap">{g.name}</td>
                    <td className="py-3.5 px-4 text-[#5d6a61] whitespace-nowrap">{g.phone}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                      Rp {Number(g.rate).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        g.status === 'TERSEDIA'
                          ? 'bg-[#e5f2ea] text-[#247844]'
                          : g.status === 'DITUGASKAN'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-gray-100 text-gray-600'
                      }`}>
                        {g.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#5d6a61] max-w-xs truncate">{g.notes || '-'}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(g)}
                          className="p-1.5 rounded-lg text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(g.id)}
                          className="p-1.5 rounded-lg text-[#e40014] hover:bg-red-50 cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Guide */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden text-xs">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">
                {editingGuide ? 'Edit Data Pemandu' : 'Tambah Pemandu Baru'}
              </h3>
              <button onClick={() => setShowModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nomor Telepon / WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tarif Honor / Sesi (Rp)</label>
                <input
                  type="number"
                  required
                  value={form.rate}
                  onChange={(e) => setForm({ ...form, rate: parseInt(e.target.value) || 100000 })}
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Status Kesiapan</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                >
                  <option value="TERSEDIA">TERSEDIA (Siap Ditugaskan)</option>
                  <option value="DITUGASKAN">DITUGASKAN (Sedang Berjalan)</option>
                  <option value="TIDAK_AKTIF">TIDAK_AKTIF (Cuti / Libur)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Catatan Kualifikasi</label>
                <textarea
                  rows="2"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Keahlian, lisensi rescue, pengalaman..."
                  className="w-full rounded-xl border border-[#dce4dd] p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1.5 border rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-[#247844] text-white rounded-lg font-semibold">Simpan Data</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
