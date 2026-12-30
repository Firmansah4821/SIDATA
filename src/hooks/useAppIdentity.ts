import { useEffect, useState } from 'react';
import {
  AppIdentity,
  IDENTITY_STORAGE_KEY,
  IDENTITY_UPDATED_EVENT,
  applyIdentityToDocument,
  getAppIdentity,
  getResolvedLogo,
  syncAppIdentityFromRemote,
} from '@/lib/app-identity';

export function useAppIdentity() {
  const [identity, setIdentity] = useState<AppIdentity>(() => getAppIdentity());

  useEffect(() => {
    applyIdentityToDocument(identity);
  }, [identity]);

  useEffect(() => {
    let active = true;
    syncAppIdentityFromRemote().then((synced) => {
      if (active) setIdentity(synced);
    });

    const handleCustomUpdate = (e: Event) => {
      const custom = e as CustomEvent<AppIdentity>;
      if (custom.detail) {
        setIdentity(custom.detail);
      } else {
        setIdentity(getAppIdentity());
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === IDENTITY_STORAGE_KEY) {
        setIdentity(getAppIdentity());
      }
    };

    window.addEventListener(IDENTITY_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      window.removeEventListener(IDENTITY_UPDATED_EVENT, handleCustomUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return {
    identity,
    logoSrc: getResolvedLogo(identity),
  };
}
