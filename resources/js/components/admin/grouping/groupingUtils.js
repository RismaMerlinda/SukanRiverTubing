const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const DAYS_FULL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function formatCurrency(amount) {
  return `Rp${Number(amount || 0).toLocaleString('id-ID')}`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [, month, day] = parts;
  return `${day} ${MONTHS_SHORT[month - 1] || ''}`.trim();
}

export function formatFullDate(dateStr) {
  if (!dateStr) return '-';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const dt = new Date(year, month - 1, day);
  const dayName = DAYS_FULL[dt.getDay()] || '';
  const monthName = MONTHS_FULL[month - 1] || '';
  return `${dayName}, ${day} ${monthName} ${year}`;
}

export function formatLongDateNoDay(dateStr) {
  if (!dateStr) return '-';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  return `${day} ${MONTHS_FULL[month - 1] || ''} ${year}`;
}

export function formatRelativeOrDate(isoString) {
  if (!isoString) return '-';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '-';
  const diffMs = Date.now() - dt.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins >= 0 && diffMins < 1) return 'baru saja';
  if (diffMins >= 1 && diffMins < 60) return `${diffMins} mnt lalu`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours >= 1 && diffHours < 24) return `${diffHours} jam lalu`;
  return `${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()] || ''}`;
}

export function formatTimestampWib(isoString) {
  if (!isoString) return '-';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '-';
  const day = dt.getDate();
  const month = MONTHS_SHORT[dt.getMonth()] || '';
  const year = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}.${mm} WIB`;
}

export function getGroupTotalParticipants(reservation) {
  const group = reservation?.group_member?.group;
  if (group) {
    if (group.total_participants !== undefined && group.total_participants !== null) {
      return Number(group.total_participants || 0);
    }
    if (Array.isArray(group.members)) {
      const inactive = ['BATAL', 'KADALUARSA', 'GAGAL'];
      return group.members.reduce((sum, m) => {
        if (m?.reservation && inactive.includes(m.reservation.reservation_status)) {
          return sum;
        }
        return sum + Number(m?.reservation?.participant_count ?? m?.participant_count ?? 0);
      }, 0);
    }
  }
  return Number(reservation?.participant_count || 0);
}

export function getGroupingStatusCode(reservation) {
  const resStatus = reservation?.reservation_status;
  const grpStatus = reservation?.grouping_status;
  const group = reservation?.group_member?.group;

  if (
    ['BATAL', 'KADALUARSA', 'GAGAL'].includes(resStatus) ||
    grpStatus === 'BATAL' ||
    group?.status === 'BATAL'
  ) {
    return 'BATAL';
  }
  if (
    resStatus === 'SELESAI' ||
    grpStatus === 'SELESAI' ||
    group?.progress_status === 'DONE' ||
    group?.status === 'SELESAI'
  ) {
    return 'SELESAI';
  }

  const groupTotal = getGroupTotalParticipants(reservation);
  if (
    groupTotal >= 7 ||
    grpStatus === 'KELOMPOK_LENGKAP' ||
    group?.status === 'KELOMPOK_LENGKAP' ||
    group?.status === 'LENGKAP'
  ) {
    return 'KELOMPOK_LENGKAP';
  }
  return 'MENUNGGU_PENGELOMPOKAN';
}

export function getReservationStatusCategory(reservation) {
  const code = getGroupingStatusCode(reservation);
  if (code === 'BATAL') return 'Batal';
  if (code === 'SELESAI') return 'Selesai';
  if (code === 'KELOMPOK_LENGKAP') return 'Lengkap';
  return 'Menunggu';
}

export function getPaymentStatusCode(reservation) {
  const payment = reservation?.payment;
  const payStatus = (payment?.payment_status || '').toUpperCase();
  const method = (payment?.payment_method || '').toUpperCase();

  if (payStatus === 'PAID') {
    return 'LUNAS';
  }
  if (payStatus === 'WAITING_VERIFICATION') {
    return 'MENUNGGU_VERIFIKASI';
  }
  if (payStatus === 'REJECTED') {
    return 'DITOLAK';
  }
  if (method === 'ONSITE' || method === 'COD') {
    return 'BAYAR_DI_TEMPAT';
  }
  return 'BELUM_BAYAR';
}

export function getReservationPaymentCategory(reservation) {
  const code = getPaymentStatusCode(reservation);
  switch (code) {
    case 'LUNAS':
      return 'Lunas';
    case 'MENUNGGU_VERIFIKASI':
      return 'Menunggu Verifikasi';
    case 'DITOLAK':
      return 'Ditolak';
    case 'BAYAR_DI_TEMPAT':
      return 'Bayar di Tempat';
    case 'BELUM_BAYAR':
    default:
      return 'Belum Bayar';
  }
}

export function getPaymentMethodLabel(paymentMethod) {
  const method = (paymentMethod || '').toUpperCase();
  if (method === 'ONSITE' || method === 'COD') {
    return 'Bayar di Tempat';
  }
  if (method === 'QRIS') {
    return 'QRIS';
  }
  if (method === 'BCA_TRANSFER') {
    return 'Transfer BCA';
  }
  return 'Transfer / Manual';
}

export function getStatusBadgeStyle(category) {
  switch (category) {
    case 'Terbaru':
      return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80';
    case 'Menunggu':
    case 'MENUNGGU_PENGELOMPOKAN':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
    case 'Lengkap':
    case 'KELOMPOK_LENGKAP':
      return 'bg-[#e5f2ea] text-[#21432e] ring-1 ring-inset ring-[#b9dec5]';
    case 'Selesai':
    case 'SELESAI':
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80';
    case 'Batal':
    case 'BATAL':
      return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80';
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80';
  }
}

export function getPaymentBadgeStyle(paymentCategory) {
  switch (paymentCategory) {
    case 'Lunas':
    case 'LUNAS':
      return 'bg-[#e5f2ea] text-[#247844] ring-1 ring-inset ring-[#b9dec5]';
    case 'Menunggu Verifikasi':
    case 'MENUNGGU_VERIFIKASI':
      return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80';
    case 'Ditolak':
    case 'DITOLAK':
      return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80';
    case 'Bayar di Tempat':
    case 'BAYAR_DI_TEMPAT':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
    case 'Belum Bayar':
    case 'BELUM_BAYAR':
      return 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200/80';
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80';
  }
}

export function getProgressLabel(progressStatus) {
  switch (progressStatus) {
    case 'NEW':
      return 'Terbaru';
    case 'IN_PROGRESS':
      return 'Sedang Diproses';
    case 'DONE':
      return 'Selesai';
    default:
      return progressStatus || '-';
  }
}

export function getProgressBadgeStyle(progressStatus) {
  switch (progressStatus) {
    case 'NEW':
      return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80';
    case 'IN_PROGRESS':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
    case 'DONE':
      return 'bg-[#e5f2ea] text-[#247844] ring-1 ring-inset ring-[#b9dec5]';
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80';
  }
}

export function getConditionLabel(conditionStatus) {
  switch (conditionStatus) {
    case 'OVERDUE':
      return 'Overdue';
    case 'PENDING':
      return 'Pending';
    case 'NORMAL':
    default:
      return 'Normal';
  }
}

export function getConditionBadgeStyle(conditionStatus) {
  switch (conditionStatus) {
    case 'OVERDUE':
      return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80';
    case 'PENDING':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
    case 'NORMAL':
    default:
      return 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200/80';
  }
}

export function getReadinessBadgeStyle(readinessLabel) {
  switch (readinessLabel) {
    case 'Terkonfirmasi':
      return 'bg-[#e5f2ea] text-[#247844] ring-1 ring-inset ring-[#b9dec5]';
    case 'Siap Berangkat':
      return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80';
    case 'Menunggu Peserta':
    default:
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
  }
}

export function getGroupingStatusLabel(codeOrReservation) {
  const code =
    typeof codeOrReservation === 'string'
      ? codeOrReservation
      : getGroupingStatusCode(codeOrReservation);

  switch (code) {
    case 'KELOMPOK_LENGKAP':
      return 'Kelompok Lengkap';
    case 'SELESAI':
      return 'Selesai';
    case 'BATAL':
      return 'Batal';
    case 'MENUNGGU_PENGELOMPOKAN':
    default:
      return 'Menunggu Pengelompokan';
  }
}

export const PRIMARY_GROUPING_TABS = [
  {
    key: 'All',
    label: 'Semua',
    dotClass: 'bg-[#18251c]',
    tooltip: 'Seluruh reservasi sesuai filter aktif.',
  },
  {
    key: 'Menunggu',
    label: 'Menunggu',
    dotClass: 'bg-amber-500',
    tooltip: 'MENUNGGU_PENGELOMPOKAN: jumlah peserta belum mencapai minimal 7 orang.',
  },
  {
    key: 'Lengkap',
    label: 'Lengkap',
    dotClass: 'bg-[#247844]',
    tooltip: 'KELOMPOK_LENGKAP: jumlah peserta sudah mencapai minimal 7 orang.',
  },
  {
    key: 'Selesai',
    label: 'Selesai',
    dotClass: 'bg-slate-500',
    tooltip: 'SELESAI: kegiatan keberangkatan telah selesai.',
  },
  {
    key: 'Batal',
    label: 'Batal',
    dotClass: 'bg-rose-500',
    tooltip: 'BATAL: kelompok atau reservasi dibatalkan / kedaluwarsa.',
  },
];

export const PAYMENT_FILTER_OPTIONS = [
  { value: '', label: 'Semua Pembayaran' },
  { value: 'BELUM_BAYAR', label: 'Belum Bayar' },
  { value: 'MENUNGGU_VERIFIKASI', label: 'Menunggu Verifikasi' },
  { value: 'LUNAS', label: 'Lunas' },
  { value: 'DITOLAK', label: 'Ditolak' },
  { value: 'BAYAR_DI_TEMPAT', label: 'Bayar di Tempat' },
];

export const RESERVATION_TABS = [
  {
    key: 'All',
    label: 'Semua',
    group: 'all',
    dotClass: 'bg-[#18251c]',
    tooltip: 'Seluruh reservasi yang masuk ke sistem — tanpa filter status maupun pembayaran.',
  },
  {
    key: 'Terbaru',
    label: 'Terbaru',
    group: 'status',
    dotClass: 'bg-sky-500',
    tooltip: 'Reservasi aktif yang baru masuk dan belum digabungkan ke dalam kelompok.',
  },
  {
    key: 'Menunggu',
    label: 'Menunggu',
    group: 'status',
    dotClass: 'bg-amber-500',
    tooltip: 'MENUNGGU_PENGELOMPOKAN: jumlah peserta dalam kelompok masih kurang dari minimal 7 orang.',
  },
  {
    key: 'Lengkap',
    label: 'Lengkap',
    group: 'status',
    dotClass: 'bg-[#247844]',
    tooltip: 'KELOMPOK_LENGKAP: jumlah peserta dalam kelompok sudah mencapai minimal 7 orang.',
  },
  {
    key: 'Selesai',
    label: 'Selesai',
    group: 'status',
    dotClass: 'bg-slate-500',
    tooltip: 'SELESAI: kegiatan keberangkatan kelompok atau reservasi telah selesai.',
  },
  {
    key: 'Batal',
    label: 'Batal',
    group: 'status',
    dotClass: 'bg-rose-500',
    tooltip: 'BATAL: kelompok atau reservasi dibatalkan / kedaluwarsa.',
  },
  {
    key: 'Lunas',
    label: 'Lunas',
    group: 'payment',
    dotClass: 'bg-[#247844]',
    tooltip: 'Pembayaran reservasi sudah dibayar penuh.',
  },
  {
    key: 'Belum Bayar',
    label: 'Belum Bayar',
    group: 'payment',
    dotClass: 'bg-slate-400',
    tooltip: 'Metode online yang belum melakukan pembayaran.',
  },
  {
    key: 'Bayar di Tempat',
    label: 'Bayar di Tempat',
    group: 'payment',
    dotClass: 'bg-amber-500',
    tooltip: 'Memilih metode pembayaran di lokasi dan belum menyelesaikan pembayaran.',
  },
];
