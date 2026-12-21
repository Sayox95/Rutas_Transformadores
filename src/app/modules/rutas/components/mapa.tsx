import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { aHora } from '@shared/rutas/fechas';
import { dentroDePoligono } from '@shared/rutas/geo';
import type { Plan } from '@shared/rutas/planificar';

interface Props {
  plan: Plan;
  visibles: Set<number>;
  diaElegido: number | null;
  titulosSumar: string[];
  /** Modo edición: tocar selecciona en vez de abrir la ficha. */
  editando?: boolean;
  seleccion?: Set<number>;
  alAlternar?: (grupo: number) => void;
  alSeleccionar?: (grupos: number[]) => void;
  /** Dibujando un polígono para seleccionar lo que quede dentro. */
  dibujando?: boolean;
  alTerminarDibujo?: () => void;
}

type Coord = [number, number];

const escapar = (s: string) =>
  s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const GRIS = '#94a3b8';
/** Con más paradas a la vista, los números se ocultan para que el mapa no se trabe. */
const MAX_ETIQUETAS = 250;

interface Parada {
  circulo: L.CircleMarker;
  lat: number;
  lon: number;
  texto: string;
  color: string;
  elegido: boolean;
}

/** Mapa del resultado: bases, paradas por cuadrilla, puntos a pie y trazados. */
export function Mapa({
  plan,
  visibles,
  diaElegido,
  titulosSumar,
  editando = false,
  seleccion,
  alAlternar,
  alSeleccionar,
  dibujando = false,
  alTerminarDibujo,
}: Props) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const capaDibujo = useRef<L.LayerGroup | null>(null);
  const capaEtiquetas = useRef<L.LayerGroup | null>(null);
  const paradas = useRef<Parada[]>([]);
  const conEtiquetas = useRef<boolean | null>(null);
  // Al dibujar, tocar una parada pone una esquina en vez de elegirla.
  const dibujandoRef = useRef(dibujando);
  dibujandoRef.current = dibujando;
  const encuadre = useRef('');
  const [vertices, setVertices] = useState<Coord[]>([]);

  /**
   * Las paradas se dibujan en el lienzo (liviano aun con miles). Los números
   * van encima solo si a la vista quedan pocas; son de solo lectura: el toque
   * lo recibe el círculo de abajo.
   */
  function ponerEtiquetas() {
    const m = mapa.current;
    const capa = capaEtiquetas.current;
    if (!m || !capa) return;
    capa.clearLayers();
    const vista = m.getBounds().pad(0.1);
    const dentro = paradas.current.filter(p => vista.contains([p.lat, p.lon]));
    const mostrar = dentro.length <= MAX_ETIQUETAS;
    if (mostrar !== conEtiquetas.current) {
      conEtiquetas.current = mostrar;
      for (const p of paradas.current) p.circulo.setRadius(mostrar ? 11 : 6);
    }
    if (!mostrar) return;
    for (const p of dentro) {
      L.marker([p.lat, p.lon], {
        icon: L.divIcon({
          className: '',
          html: `<div style="min-width:22px;height:22px;padding:0 4px;border-radius:11px;background:${p.color};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font:600 11px system-ui;box-shadow:${
            p.elegido ? '0 0 0 3px #0f172a' : '0 1px 3px #0005'
          };transform:scale(${p.elegido ? 1.2 : 1})">${p.texto}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
        interactive: false,
        keyboard: false,
        zIndexOffset: p.elegido ? 500 : 0,
      }).addTo(capa);
    }
  }

  const inicio = plan.bases[0]!;
  useEffect(() => {
    if (!div.current || mapa.current) return;
    // Sin teclado: Leaflet enfoca el mapa al tocarlo y, si está cortado
    // abajo, la página salta entre el inicio y el fin del toque.
    const m = L.map(div.current, {
      preferCanvas: true,
      keyboard: false,
    }).setView([inicio.lat, inicio.lon], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(m);
    capa.current = L.layerGroup().addTo(m);
    capaEtiquetas.current = L.layerGroup().addTo(m);
    capaDibujo.current = L.layerGroup().addTo(m);
    mapa.current = m;
    m.on('moveend', () => ponerEtiquetas());
    // El contenedor puede medirse oculto: se ajusta al hacerse visible.
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(div.current);
    return () => {
      obs.disconnect();
      // Detener animaciones antes de quitar el mapa: si no, Leaflet
      // termina un zoom sobre un mapa que ya no existe.
      m.stop();
      m.off();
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
    paradas.current = [];
    conEtiquetas.current = null;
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
        interactive: !editando,
      })
        .bindPopup(`<b>${escapar(b.nombre)}</b>`)
        .addTo(g);
    });

    /** Parada: círculo en el lienzo; el número lo pone ponerEtiquetas. */
    const marcador = (
      gi: number,
      texto: string,
      color: string,
      ficha: () => string,
    ) => {
      const grupo = plan.grupos[gi]!;
      const principal = grupo.puntos[grupo.principal]!;
      const elegido = seleccion?.has(gi) ?? false;
      const circulo = L.circleMarker([principal.lat, principal.lon], {
        radius: 6,
        color: elegido ? '#0f172a' : '#fff',
        weight: elegido ? 3 : 2,
        fillColor: color,
        fillOpacity: 1,
      });
      if (editando)
        circulo.on('click', () => !dibujandoRef.current && alAlternar?.(gi));
      else circulo.bindPopup(ficha);
      circulo.addTo(g);
      if (elegido) circulo.bringToFront();
      paradas.current.push({
        circulo,
        lat: principal.lat,
        lon: principal.lon,
        texto,
        color,
        elegido,
      });
      limites.extend([principal.lat, principal.lon]);
    };

    for (const c of plan.cuadrillas) {
      if (!visibles.has(c.indice)) continue;
      c.dias.forEach((d, di) => {
        if (diaElegido !== null && d.numero !== diaElegido) return;
        const trazo = c.trazados[di];
        if (trazo && trazo.length > 1) {
          L.polyline(trazo, {
            color: c.color,
            weight: 4,
            opacity: editando ? 0.45 : 0.8,
            interactive: false,
          }).addTo(g);
        }
        d.paradas.forEach((p, orden) => {
          const grupo = plan.grupos[p.grupo]!;
          const principal = grupo.puntos[grupo.principal]!;
          // La ficha se arma al abrirla, no por cada parada dibujada.
          const ficha = () => {
            const sumas = grupo.sumas
              .map(
                (v, i) =>
                  `${escapar(titulosSumar[i] ?? '')}: <b>${v.toLocaleString('es-HN')}</b>`,
              )
              .join('<br>');
            return `<b>${escapar(c.nombre)} · Día ${d.numero} · #${orden + 1}</b><br>${escapar(
              grupo.clave,
            )}${principal.nombre ? ` · ${escapar(principal.nombre)}` : ''}<br>${aHora(p.llegada)}–${aHora(
              p.salida,
            )} · ${grupo.puntos.length} punto${grupo.puntos.length === 1 ? '' : 's'}${sumas ? `<br>${sumas}` : ''}`;
          };
          // Puntos a pie del grupo y su recorrido.
          if (grupo.puntos.length > 1) {
            L.polyline(
              grupo.ordenCaminata.map(
                i => [grupo.puntos[i]!.lat, grupo.puntos[i]!.lon] as Coord,
              ),
              {
                color: c.color,
                weight: 2,
                dashArray: '4 4',
                opacity: 0.7,
                interactive: false,
              },
            ).addTo(g);
            grupo.puntos.forEach((pt, i) => {
              if (i === grupo.principal) return;
              const cm = L.circleMarker([pt.lat, pt.lon], {
                radius: 4,
                color: '#fff',
                weight: 1,
                fillColor: c.color,
                fillOpacity: 0.9,
              });
              if (editando)
                cm.on(
                  'click',
                  () => !dibujandoRef.current && alAlternar?.(p.grupo),
                );
              else
                cm.bindPopup(
                  `<b>${escapar(pt.id)}</b>${pt.nombre ? `<br>${escapar(pt.nombre)}` : ''}<br>Grupo ${escapar(grupo.clave)}`,
                );
              cm.addTo(g);
              limites.extend([pt.lat, pt.lon]);
            });
          }
          marcador(p.grupo, String(orden + 1), c.color, ficha);
        });
      });
    }

    // Quitados: solo en edición, en gris, para poder devolverlos.
    if (editando) {
      plan.grupos.forEach((grupo, gi) => {
        if (!grupo.quitado) return;
        const principal = grupo.puntos[grupo.principal]!;
        marcador(
          gi,
          '×',
          GRIS,
          () =>
            `<b>${escapar(grupo.clave)}</b>${principal.nombre ? `<br>${escapar(principal.nombre)}` : ''}<br>Quitado`,
        );
      });
    }

    // Encuadrar solo al cambiar qué se ve, no al editar ni al seleccionar.
    const clave = `${[...visibles].sort().join(',')}|${diaElegido}`;
    if (clave !== encuadre.current && limites.isValid()) {
      encuadre.current = clave;
      m.fitBounds(limites, { padding: [30, 30], maxZoom: 16, animate: false });
    }
    ponerEtiquetas();
  }, [
    plan,
    visibles,
    diaElegido,
    titulosSumar,
    editando,
    seleccion,
    alAlternar,
  ]);

  // Dibujo del polígono: cada toque agrega un vértice.
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    setVertices([]);
    if (!dibujando) return;
    m.doubleClickZoom.disable();
    m.getContainer().style.cursor = 'crosshair';
    const alTocar = (e: L.LeafletMouseEvent) =>
      setVertices(v => [...v, [e.latlng.lat, e.latlng.lng]]);
    m.on('click', alTocar);
    return () => {
      m.off('click', alTocar);
      m.doubleClickZoom.enable();
      m.getContainer().style.cursor = '';
    };
  }, [dibujando]);

  useEffect(() => {
    const capa = capaDibujo.current;
    if (!capa) return;
    capa.clearLayers();
    if (!vertices.length) return;
    L.polygon(vertices, {
      color: '#0f172a',
      weight: 2,
      dashArray: '6 4',
      fillOpacity: 0.08,
      interactive: false,
    }).addTo(capa);
    vertices.forEach(v =>
      L.circleMarker(v, {
        radius: 4,
        color: '#0f172a',
        fillColor: '#fff',
        fillOpacity: 1,
        weight: 2,
        interactive: false,
      }).addTo(capa),
    );
  }, [vertices]);

  /** Lo que se ve y queda dentro del polígono pasa a la selección. */
  const cerrarPoligono = () => {
    const dentro: number[] = [];
    const visto = (gi: number) => {
      const g = plan.grupos[gi]!;
      const p = g.puntos[g.principal]!;
      if (dentroDePoligono(p.lat, p.lon, vertices)) dentro.push(gi);
    };
    for (const c of plan.cuadrillas) {
      if (!visibles.has(c.indice)) continue;
      for (const d of c.dias) {
        if (diaElegido !== null && d.numero !== diaElegido) continue;
        d.paradas.forEach(p => visto(p.grupo));
      }
    }
    plan.grupos.forEach((g, gi) => g.quitado && visto(gi));
    alSeleccionar?.(dentro);
    alTerminarDibujo?.();
  };

  return (
    <div className="relative h-full min-h-[320px] w-full">
      <div ref={div} className="h-full w-full rounded-2xl" />
      {dibujando && (
        <div className="animar-subir absolute inset-x-2 bottom-6 z-[1000] flex items-center gap-3 whitespace-nowrap rounded-xl bg-white/95 px-3 py-2 text-xs shadow sm:text-sm">
          <span className="min-w-0 flex-1 truncate text-slate-600">
            {vertices.length < 3
              ? 'Toque las esquinas del área'
              : `${vertices.length} esquinas`}
          </span>
          {vertices.length > 0 && (
            <button
              type="button"
              className="text-slate-600 hover:underline"
              onClick={() => setVertices(v => v.slice(0, -1))}
            >
              Borrar
            </button>
          )}
          <button
            type="button"
            className="text-slate-600 hover:underline"
            onClick={alTerminarDibujo}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={vertices.length < 3}
            className="rounded-lg bg-teal-700 px-3 py-1 font-medium text-white disabled:opacity-40"
            onClick={cerrarPoligono}
          >
            Seleccionar
          </button>
        </div>
      )}
    </div>
  );
}
