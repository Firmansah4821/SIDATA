import { useEffect, useState } from 'react';
import {
  AppIdentity,
  IDENTITY_STORAGE_KEY,
  IDENTITY_UPDATED_EVENT,
  applyIdentityToDocument,
  getAppIdentity,
  getResolvedLogo,
  isInitialIdentitySynced,
  syncAppIdentityFromRemote,
} from '@/lib/app-identity';

export function useAppIdentity() {
  const [identity, setIdentity] = useState<AppIdentity>(() => getAppIdentity());
  const [ready, setReady] = useState<boolean>(() => isInitialIdentitySynced());

  useEffect(() => {
    applyIdentityToDocument(identity);
  }, [identity]);

  useEffect(() => {
    let active = true;

    // Tunggu sinkronisasi remote + preload logo hingga maksimal 4.5 detik pada perangkat/akun baru
    // (perangkat yang sudah punya cache lokal langsung ready = true dalam 0ms)
    const fallbackTimer = !isInitialIdentitySynced()
      ? setTimeout(() => {
          if (active) setReady(true);
        }, 4500)
      : undefined;

    syncAppIdentityFromRemote().then((synced) => {
      if (!active) return;
      setIdentity(synced);
      setReady(true);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    });

    const handleCustomUpdate = (e: Event) => {
      const custom = e as CustomEvent<AppIdentity>;
      if (custom.detail) {
        setIdentity(custom.detail);
      } else {
        setIdentity(getAppIdentity());
      }
      setReady(true);
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === IDENTITY_STORAGE_KEY) {
        setIdentity(getAppIdentity());
        setReady(true);
      }
    };

    window.addEventListener(IDENTITY_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      window.removeEventListener(IDENTITY_UPDATED_EVENT, handleCustomUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return {
    identity,
    logoSrc: getResolvedLogo(identity),
    ready,
  };
}
