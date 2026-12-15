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

export function getReservationStatusCategory(reservation) {
  const status = reservation?.reservation_status;
  if (['BATAL', 'KADALUARSA', 'GAGAL'].includes(status)) {
    return 'Batal';
  }
  if (status === 'SELESAI') {
    return 'Selesai';
  }
  if (status === 'MENUNGGU_PEMBAYARAN') {
    return 'Terbaru';
  }
  if ((reservation?.participant_count || 0) >= 7) {
    return 'Lengkap';
  }
  return 'Menunggu';
}

export function getReservationPaymentCategory(reservation) {
  const payment = reservation?.payment;
  if (payment?.payment_status === 'PAID') {
    return 'Lunas';
  }
  const method = (payment?.payment_method || '').toUpperCase();
  if (method === 'ONSITE' || method === 'COD') {
    return 'Bayar di Tempat';
  }
  return 'Belum Bayar';
}

export function getPaymentMethodLabel(paymentMethod) {
  const method = (paymentMethod || '').toUpperCase();
  if (method === 'ONSITE' || method === 'COD') {
    return 'Bayar di Tempat';
  }
  return 'Online / Transfer';
}

export function getStatusBadgeStyle(category) {
  switch (category) {
    case 'Terbaru':
      return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80';
    case 'Menunggu':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
    case 'Lengkap':
      return 'bg-[#e5f2ea] text-[#21432e] ring-1 ring-inset ring-[#b9dec5]';
    case 'Selesai':
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80';
    case 'Batal':
      return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80';
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80';
  }
}

export function getPaymentBadgeStyle(paymentCategory) {
  switch (paymentCategory) {
    case 'Lunas':
      return 'bg-[#e5f2ea] text-[#247844] ring-1 ring-inset ring-[#b9dec5]';
    case 'Bayar di Tempat':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
    case 'Belum Bayar':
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
    tooltip: 'Reservasi baru buatan user yang belum diproses admin.',
  },
  {
    key: 'Menunggu',
    label: 'Menunggu',
    group: 'status',
    dotClass: 'bg-amber-500',
    tooltip: 'Jumlah peserta kurang dari 7 orang — butuh peserta tambahan/pengelompokan.',
  },
  {
    key: 'Lengkap',
    label: 'Lengkap',
    group: 'status',
    dotClass: 'bg-[#247844]',
    tooltip: 'Jumlah peserta sudah mencapai minimal 7 orang.',
  },
  {
    key: 'Selesai',
    label: 'Selesai',
    group: 'status',
    dotClass: 'bg-slate-500',
    tooltip: 'Aktivitas reservasi sudah selesai (ditandai admin).',
  },
  {
    key: 'Batal',
    label: 'Batal',
    group: 'status',
    dotClass: 'bg-rose-500',
    tooltip: 'Reservasi dibatalkan atau kadaluarsa.',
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
