import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useRegisterSW } from 'virtual:pwa-register/react';

export type PwaUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'unsupported'
  | 'error';

const AUTO_CHECK_INTERVAL_MS = 10 * 60 * 1000;

function waitForInstallingWorker(
  worker: ServiceWorker,
  timeoutMs = 20000
): Promise<'installed' | 'redundant' | 'timeout'> {
  if (worker.state === 'installed') return Promise.resolve('installed');
  if (worker.state === 'redundant') return Promise.resolve('redundant');

  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      worker.removeEventListener('statechange', onStateChange);
      resolve('timeout');
    }, timeoutMs);

    const onStateChange = () => {
      if (worker.state === 'installed' || worker.state === 'redundant') {
        window.clearTimeout(timer);
        worker.removeEventListener('statechange', onStateChange);
        resolve(worker.state);
      }
    };

    worker.addEventListener('statechange', onStateChange);
  });
}

export function usePwaUpdate(isOnline: boolean) {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastAutoCheckRef = useRef<number>(0);
  const checkingRef = useRef<boolean>(false);

  const [status, setStatus] = useState<PwaUpdateStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('Belum diperiksa');
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registrationRef.current = registration;
      }
    },
    onRegisterError(error) {
      console.warn('[PWA] Service Worker register error:', error);
    },
  });

  const applyUpdate = useCallback(async () => {
    setIsApplying(true);
    try {
      await updateServiceWorker(true);
    } catch (err) {
      setIsApplying(false);
      const msg = err instanceof Error ? err.message : 'Gagal menerapkan update PWA.';
      toast.error(msg);
    }
  }, [updateServiceWorker]);

  useEffect(() => {
    if (!needRefresh) return;
    setStatus('available');
    setStatusMessage('Versi baru siap diterapkan!');
    toast('Pembaruan Adam Studio tersedia', {
      id: 'pwa-update-available',
      description: 'Muat ulang untuk mendapatkan versi terbaru.',
      duration: 12000,
      action: {
        label: 'Update',
        onClick: () => {
          void applyUpdate();
        },
      },
    });
  }, [needRefresh, applyUpdate]);

  const checkForUpdate = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (checkingRef.current) return;

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setStatus('error');
        setStatusMessage('Offline — sambungkan internet untuk cek update.');
        if (!silent) toast.error('Tidak dapat memeriksa update saat offline.');
        return;
      }

      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        setStatus('unsupported');
        setStatusMessage('Browser ini tidak mendukung Service Worker PWA.');
        if (!silent) toast.info('Browser ini tidak mendukung Service Worker PWA.');
        return;
      }

      checkingRef.current = true;
      setIsChecking(true);
      setStatus('checking');
      setStatusMessage('Memeriksa pembaruan...');

      try {
        const reg =
          registrationRef.current ??
          (await navigator.serviceWorker.getRegistration()) ??
          null;

        if (!reg) {
          setStatus('unsupported');
          setStatusMessage('Service Worker nonaktif (mode dev atau belum terdaftar).');
          if (!silent) {
            toast.info('Service Worker belum aktif', {
              description: 'Cek update PWA aktif saat berjalan di build production / Vercel.',
            });
          }
          return;
        }

        registrationRef.current = reg;
        lastAutoCheckRef.current = Date.now();
        setLastCheckedAt(Date.now());

        if (reg.waiting || needRefresh) {
          setNeedRefresh(true);
          setStatus('available');
          setStatusMessage('Versi baru sudah siap diterapkan!');
          if (!silent) {
            toast.success('Pembaruan tersedia!', {
              description: 'Klik Update untuk memuat ulang ke versi terbaru.',
              action: {
                label: 'Update',
                onClick: () => {
                  void applyUpdate();
                },
              },
            });
          }
          return;
        }

        await reg.update();

        const installingWorker = reg.installing;
        if (reg.waiting) {
          setNeedRefresh(true);
          setStatus('available');
          setStatusMessage('Versi baru siap diterapkan!');
          if (!silent) {
            toast.success('Pembaruan tersedia!', {
              action: {
                label: 'Update',
                onClick: () => {
                  void applyUpdate();
                },
              },
            });
          }
          return;
        }

        if (installingWorker) {
          setStatusMessage('Mengunduh pembaruan baru...');
          const state = await waitForInstallingWorker(installingWorker);
          if (state === 'installed' && (reg.waiting || navigator.serviceWorker.controller)) {
            setNeedRefresh(true);
            setStatus('available');
            setStatusMessage('Pembaruan selesai diunduh & siap diterapkan!');
            if (!silent) {
              toast.success('Pembaruan siap diterapkan!', {
                action: {
                  label: 'Update',
                  onClick: () => {
                    void applyUpdate();
                  },
                },
              });
            }
            return;
          }
          if (state === 'redundant') {
            setStatus('error');
            setStatusMessage('Instalasi pembaruan dibatalkan oleh browser.');
            if (!silent) toast.error('Gagal mengunduh pembaruan PWA.');
            return;
          }
        }

        setStatus('up-to-date');
        setStatusMessage('Adam Studio sudah versi terbaru.');
        if (!silent) {
          toast.success('Aplikasi sudah versi terbaru', {
            description: `Versi aktif: v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '5.2.0'}`,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memeriksa pembaruan PWA.';
        setStatus('error');
        setStatusMessage(msg);
        if (!silent) toast.error(msg);
      } finally {
        checkingRef.current = false;
        setIsChecking(false);
      }
    },
    [isOnline, needRefresh, setNeedRefresh, applyUpdate]
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (!isOnline || checkingRef.current || needRefresh) return;
      if (Date.now() - lastAutoCheckRef.current < AUTO_CHECK_INTERVAL_MS) return;
      void checkForUpdate({ silent: true });
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [isOnline, needRefresh, checkForUpdate]);

  return {
    appVersion: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '5.2.0',
    needRefresh,
    status,
    statusMessage,
    lastCheckedAt,
    isChecking,
    isApplying,
    checkForUpdate,
    applyUpdate,
  };
}
