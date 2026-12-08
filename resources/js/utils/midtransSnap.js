let snapScriptPromise = null;

export function loadMidtransSnap(snapJsUrl, clientKey) {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not available'));
  }

  if (window.snap && typeof window.snap.pay === 'function') {
    return Promise.resolve(window.snap);
  }

  if (snapScriptPromise) {
    return snapScriptPromise;
  }

  snapScriptPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('midtrans-snap-script');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.snap));
      existing.addEventListener('error', () => {
        snapScriptPromise = null;
        reject(new Error('Gagal memuat skrip pembayaran digital.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.id = 'midtrans-snap-script';
    script.src = snapJsUrl || 'https://app.sandbox.midtrans.com/snap/snap.js';
    if (clientKey) {
      script.setAttribute('data-client-key', clientKey);
    }
    script.async = true;

    script.onload = () => {
      if (window.snap) {
        resolve(window.snap);
      } else {
        snapScriptPromise = null;
        reject(new Error('Modul pembayaran digital tidak tersedia setelah dimuat.'));
      }
    };

    script.onerror = () => {
      snapScriptPromise = null;
      reject(new Error('Gagal memuat modul pembayaran digital. Periksa koneksi internet Anda.'));
    };

    document.body.appendChild(script);
  });

  return snapScriptPromise;
}
