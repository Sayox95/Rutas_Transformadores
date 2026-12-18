import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { alCambiarCaptura, capturaEnCurso } from './captura';

/**
 * Aplica una versión nueva sola en un momento tranquilo: sin archivo cargado.
 * Revisa por eventos (abrir, volver, foco, conexión), nunca en intervalos.
 */
export function useActualizacion() {
  const ultima = useRef(0);
  const [pendiente, setPendiente] = useState(false);
  const {
    needRefresh: [hayNueva],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      const revisar = () => {
        if (Date.now() - ultima.current < 5000) return;
        ultima.current = Date.now();
        void registro.update().catch(() => {});
      };
      window.addEventListener('focus', revisar);
      window.addEventListener('online', revisar);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') revisar();
      });
    },
  });

  // Sin service worker al mando (recarga forzada): compara con /version.json.
  useEffect(() => {
    if (navigator.serviceWorker?.controller) return;
    fetch('/version.json', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((v: { version?: string } | null) => {
        if (v?.version && v.version !== __VERSION_APP__ && !capturaEnCurso()) {
          location.reload();
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!hayNueva) return;
    const aplicar = () => {
      if (capturaEnCurso()) {
        setPendiente(true);
        return;
      }
      void updateServiceWorker(true);
    };
    aplicar();
    return alCambiarCaptura(aplicar);
  }, [hayNueva, updateServiceWorker]);

  return { pendiente: hayNueva && pendiente };
}
