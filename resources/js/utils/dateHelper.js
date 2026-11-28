/**
 * Indonesian date helper functions matching Sukan River Tubing reference format.
 */

const DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

/**
 * Format date string (YYYY-MM-DD) to short day name (e.g. 'Sab')
 */
export function dayShort(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  return DAYS_SHORT[d.getUTCDay()];
}

/**
 * Format date string (YYYY-MM-DD) to e.g. '28 Nov 2026' or '28 Nov'
 */
export function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  const day = d.getUTCDate().toString().padStart(2, '0');
  const month = MONTHS_SHORT[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Format date string (YYYY-MM-DD) to Indonesian long format, e.g. '28 November 2026'
 */
export function formatDateID(dateStr, includeDayName = false) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  const dayName = DAYS_SHORT[d.getUTCDay()];
  const day = d.getUTCDate();
  const month = MONTHS_LONG[d.getUTCMonth()];
  const year = d.getUTCFullYear();

  if (includeDayName) {
    return `${dayName}, ${day} ${month} ${year}`;
  }
  return `${day} ${month} ${year}`;
}

/**
 * Add days to a YYYY-MM-DD date string
 */
export function addDaysStr(dateStr, days) {
  if (!dateStr) {
    const today = new Date();
    dateStr = today.toISOString().split('T')[0];
  }
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

/**
 * Format date string (YYYY-MM-DD) to Indonesian full format with day name, e.g. 'Sabtu, 28 November 2026'
 */
export function formatDateFull(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dayName = dayNames[d.getUTCDay()];
  const day = d.getUTCDate();
  const month = MONTHS_LONG[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  return `${dayName}, ${day} ${month} ${year}`;
}

/**
 * Format Year and Month (1-12) to Indonesian format, e.g. 'November 2026'
 */
export function formatMonthYear(year, monthIndex0) {
  return `${MONTHS_LONG[monthIndex0]} ${year}`;
}

/**
 * Check if a date string is before today
 */
export function isDateBefore(dateStr, compareDateStr) {
  if (!dateStr || !compareDateStr) return false;
  return dateStr < compareDateStr;
}

/**
 * Get matrix of days for a month (Sunday to Saturday)
 * Returns array of objects { day, dateStr, isCurrentMonth, isPast }
 */
export function getMonthCalendarMatrix(year, monthIndex0, todayStr) {
  const firstDayOfWeek = new Date(Date.UTC(year, monthIndex0, 1)).getUTCDay(); // 0=Sunday
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, monthIndex0, 0)).getUTCDate();

  const matrix = [];

  // Previous month trailing days
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const prevDay = prevMonthDays - i;
    const prevMonth = monthIndex0 === 0 ? 11 : monthIndex0 - 1;
    const prevYear = monthIndex0 === 0 ? year - 1 : year;
    const dateStr = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(prevDay).padStart(2, '0')}`;
    matrix.push({
      day: prevDay,
      dateStr,
      isCurrentMonth: false,
      isPast: dateStr < todayStr,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    matrix.push({
      day,
      dateStr,
      isCurrentMonth: true,
      isPast: dateStr < todayStr,
    });
  }

  // Next month leading days to complete week (multiples of 7)
  const remaining = (7 - (matrix.length % 7)) % 7;
  for (let day = 1; day <= remaining; day++) {
    const nextMonth = monthIndex0 === 11 ? 0 : monthIndex0 + 1;
    const nextYear = monthIndex0 === 11 ? year + 1 : year;
    const dateStr = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    matrix.push({
      day,
      dateStr,
      isCurrentMonth: false,
      isPast: dateStr < todayStr,
    });
  }

  return matrix;
}
