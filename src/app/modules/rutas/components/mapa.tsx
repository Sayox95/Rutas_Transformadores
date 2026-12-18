import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Plan } from '@shared/rutas/planificar';
import { aHora } from '@shared/rutas/fechas';

interface Props {
  plan: Plan;
  visibles: Set<number>;
  diaElegido: number | null;
  titulosSumar: string[];
}

const escapar = (s: string) =>
  s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** Mapa del resultado: bases, paradas por cuadrilla, puntos a pie y trazados. */
export function Mapa({ plan, visibles, diaElegido, titulosSumar }: Props) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);

  const inicio = plan.bases[0]!;
  useEffect(() => {
    if (!div.current || mapa.current) return;
    const m = L.map(div.current, { preferCanvas: true }).setView(
      [inicio.lat, inicio.lon],
      13,
    );
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(m);
    capa.current = L.layerGroup().addTo(m);
    mapa.current = m;
    // El contenedor puede medirse oculto: se ajusta al hacerse visible.
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(div.current);
    return () => {
      obs.disconnect();
      m.remove();
      mapa.current = null;
    };
    // Solo al montar: después el encuadre lo hace el efecto de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = mapa.current;
    const g = capa.current;
    if (!m || !g) return;
    g.clearLayers();
    const varias = plan.bases.length > 1;
    const limites = L.latLngBounds([]);
    plan.bases.forEach((b, bi) => {
      // Una base sin cuadrillas visibles no se muestra (si hay varias).
      if (
        varias &&
        !plan.cuadrillas.some(c => c.base === bi && visibles.has(c.indice))
      )
        return;
      limites.extend([b.lat, b.lon]);
      L.marker([b.lat, b.lon], {
        icon: L.divIcon({
          className: '',
          html: '<div style="width:26px;height:26px;border-radius:8px;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 1px 4px #0005">🏠</div>',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
        zIndexOffset: 1000,
      })
        .bindPopup(`<b>${escapar(b.nombre)}</b>`)
        .addTo(g);
    });

    for (const c of plan.cuadrillas) {
      if (!visibles.has(c.indice)) continue;
      c.dias.forEach((d, di) => {
        if (diaElegido !== null && d.numero !== diaElegido) return;
        const trazo = c.trazados[di];
        if (trazo && trazo.length > 1) {
          L.polyline(trazo, { color: c.color, weight: 4, opacity: 0.8 }).addTo(
            g,
          );
        }
        d.paradas.forEach((p, orden) => {
          const grupo = plan.grupos[p.grupo]!;
          const principal = grupo.puntos[grupo.principal]!;
          const sumas = grupo.sumas
            .map(
              (v, i) =>
                `${escapar(titulosSumar[i] ?? '')}: <b>${v.toLocaleString('es-HN')}</b>`,
            )
            .join('<br>');
          const html = `<b>${escapar(c.nombre)} · Día ${d.numero} · #${orden + 1}</b><br>${escapar(
            grupo.clave,
          )}${principal.nombre ? ` · ${escapar(principal.nombre)}` : ''}<br>${aHora(p.llegada)}–${aHora(
            p.salida,
          )} · ${grupo.puntos.length} punto${grupo.puntos.length === 1 ? '' : 's'}${sumas ? `<br>${sumas}` : ''}`;
          // Puntos a pie del grupo y su recorrido.
          if (grupo.puntos.length > 1) {
            L.polyline(
              grupo.ordenCaminata.map(
                i =>
                  [grupo.puntos[i]!.lat, grupo.puntos[i]!.lon] as [
                    number,
                    number,
                  ],
              ),
              { color: c.color, weight: 2, dashArray: '4 4', opacity: 0.7 },
            ).addTo(g);
            grupo.puntos.forEach((pt, i) => {
              if (i === grupo.principal) return;
              L.circleMarker([pt.lat, pt.lon], {
                radius: 4,
                color: '#fff',
                weight: 1,
                fillColor: c.color,
                fillOpacity: 0.9,
              })
                .bindPopup(
                  `<b>${escapar(pt.id)}</b>${pt.nombre ? `<br>${escapar(pt.nombre)}` : ''}<br>Grupo ${escapar(grupo.clave)}`,
                )
                .addTo(g);
              limites.extend([pt.lat, pt.lon]);
            });
          }
          L.marker([principal.lat, principal.lon], {
            icon: L.divIcon({
              className: '',
              html: `<div style="min-width:22px;height:22px;padding:0 4px;border-radius:11px;background:${c.color};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font:600 11px system-ui;box-shadow:0 1px 3px #0005">${orden + 1}</div>`,
              iconSize: [22, 22],
              iconAnchor: [11, 11],
            }),
          })
            .bindPopup(html)
            .addTo(g);
          limites.extend([principal.lat, principal.lon]);
        });
      });
    }
    if (limites.isValid())
      m.fitBounds(limites, { padding: [30, 30], maxZoom: 16 });
  }, [plan, visibles, diaElegido, titulosSumar]);

  return <div ref={div} className="h-full min-h-[320px] w-full rounded-2xl" />;
}
