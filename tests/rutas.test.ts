import { describe, expect, it } from 'vitest';
import { MAX_CUADRILLAS } from '../shared/constantes';
import {
  asignarRol,
  columnaQueOcupa,
  sugerirRoles,
  validarMapeo,
} from '../shared/rutas/columnas';
import { armarCronograma } from '../shared/rutas/cronograma';
import { diaDeTrabajo } from '../shared/rutas/fechas';
import { construirGrupos } from '../shared/rutas/grupos';
import { leerCsv, separarEncabezados } from '../shared/rutas/leer-csv';
import { aCoordenadas, aNumero } from '../shared/rutas/numeros';
import { costo, recorridoCerrado, repartir } from '../shared/rutas/optimizar';
import {
  generarPlan,
  proveedorEstimado,
  reintentarEstimadas,
  reorganizarPlan,
  type ConfigPlan,
  type ProveedorRuteo,
} from '../shared/rutas/planificar';
import { asignarBases } from '../shared/rutas/bases';
import { dentroDePoligono } from '../shared/rutas/geo';
import { construirPuntos } from '../shared/rutas/puntos';

const CSV = `Tipo;ID_APOYO;ID_Transformador;CantidadClientes;Latitud;Longitud
Transformador;T1;TR-1;3;15,4880;-87,9798
Apoyo;A1;TR-1;2;15,4884;-87,9801
Apoyo;A2;TR-1;"1";15,4878;-87,9795
Transformador;T2;TR-2;5;15,5000;-87,9900
Apoyo;A3;TR-2;0;15,5003;-87,9904
`;

describe('lectura', () => {
  it('lee CSV con punto y coma, comillas y coma decimal', () => {
    const filas = leerCsv(CSV);
    expect(filas).toHaveLength(6);
    expect(filas[3]).toEqual([
      'Apoyo',
      'A2',
      'TR-1',
      '1',
      '15,4878',
      '-87,9795',
    ]);
  });

  it('respeta comas dentro de comillas y comillas escapadas', () => {
    const filas = leerCsv('a,b\n"x, y","dice ""hola"""\n');
    expect(filas[1]).toEqual(['x, y', 'dice "hola"']);
  });

  it('completa encabezados vacíos o repetidos', () => {
    const r = separarEncabezados([
      ['ID', '', 'ID'],
      ['1', '2', '3'],
    ]);
    expect(r.encabezados).toEqual(['ID', 'Columna 2', 'ID (2)']);
  });

  it('convierte números en formatos comunes', () => {
    expect(aNumero('1.234,5')).toBe(1234.5);
    expect(aNumero('1,234.5')).toBe(1234.5);
    expect(aNumero('-87,97')).toBe(-87.97);
    expect(aNumero('abc')).toBeNull();
    expect(aCoordenadas('15.48, -87.97')).toEqual([15.48, -87.97]);
    expect(aCoordenadas('15,48, -87,97')).toEqual([15.48, -87.97]);
  });
});

describe('roles de columna', () => {
  const enc = [
    'Tipo',
    'ID_APOYO',
    'ID_Transformador',
    'CantidadClientes',
    'Latitud',
    'Longitud',
  ];

  it('propone roles por el nombre', () => {
    expect(sugerirRoles(enc).map(d => d.rol)).toEqual([
      'tipo',
      'id',
      'grupo',
      'ignorar',
      'latitud',
      'longitud',
    ]);
  });

  it('un rol único no se asigna a dos columnas, Sumar sí', () => {
    let m = sugerirRoles(enc);
    expect(columnaQueOcupa(m, 'latitud', 3)).toBe(4);
    expect(asignarRol(m, 3, 'latitud')).toBe(m);
    m = asignarRol(m, 3, 'sumar');
    m = asignarRol(m, 0, 'sumar');
    expect(m.filter(d => d.rol === 'sumar')).toHaveLength(2);
  });

  it('Coordenadas excluye Latitud y Longitud', () => {
    const m = sugerirRoles(enc);
    expect(columnaQueOcupa(m, 'coordenadas', 3)).toBe(4);
  });

  it('exige ID, ubicación y el valor principal si hay Tipo', () => {
    expect(validarMapeo(sugerirRoles(enc), '')).toEqual([
      'Indique qué valor de Tipo marca el punto principal',
    ]);
    expect(validarMapeo([{ rol: 'ignorar' }], '')).toHaveLength(2);
  });
});

describe('puntos y grupos', () => {
  const { encabezados, filas } = separarEncabezados(leerCsv(CSV));
  const mapeo = asignarRol(sugerirRoles(encabezados), 3, 'sumar');

  it('interpreta las filas y suma por grupo', () => {
    const { puntos, errores } = construirPuntos(filas, mapeo);
    expect(errores).toEqual([]);
    const grupos = construirGrupos(puntos, 'transformador');
    expect(grupos.map(g => [g.clave, g.puntos.length, g.sumas[0]])).toEqual([
      ['TR-1', 3, 6],
      ['TR-2', 2, 5],
    ]);
    expect(grupos[0]!.puntos[grupos[0]!.principal]!.id).toBe('T1');
  });

  it('separa filas con errores y detecta coordenadas intercambiadas', () => {
    const { puntos, errores } = construirPuntos(
      [
        ['Apoyo', 'X1', 'G', '1', '-87.9', '15.4'],
        ['Apoyo', 'X2', 'G', '1', '15.4', '-87.9'],
        ['Apoyo', 'X3', 'G', 'mucho', '15.4', '-87.9'],
        ['Apoyo', 'X2', 'G', '1', '15.4', '-87.9'],
        ['Apoyo', '', 'G', '1', '15.4', '-87.9'],
      ],
      mapeo,
    );
    expect(puntos).toHaveLength(1);
    expect(errores.map(e => e.mensaje)).toEqual([
      'Latitud y longitud parecen intercambiadas',
      '«mucho» no es un número',
      'ID repetido: X2',
      'Sin ID',
    ]);
  });
});

describe('optimización', () => {
  it('el recorrido cerrado vuelve al inicio y 2-opt no empeora', () => {
    const pts = [
      [0, 0],
      [0, 2],
      [2, 2],
      [2, 0],
      [1, 3],
    ];
    const m = pts.map(a =>
      pts.map(b => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)),
    );
    const r = recorridoCerrado(m, 0, [0, 1, 2, 3, 4]);
    expect(r[0]).toBe(0);
    expect(r[r.length - 1]).toBe(0);
    expect(new Set(r).size).toBe(5);
    expect(costo(m, r)).toBeLessThan(10);
  });

  it('reparte con carga equilibrada', () => {
    const lugares = Array.from({ length: 60 }, (_, i) => ({
      lat: 15 + (i % 10) * 0.01,
      lon: -88 + Math.floor(i / 10) * 0.01,
      carga: i < 30 ? 10 : 30,
    }));
    const a = repartir(lugares, 3);
    const cargas = [0, 1, 2].map(c =>
      lugares.reduce((s, l, i) => s + (a[i] === c ? l.carga : 0), 0),
    );
    const promedio = cargas.reduce((x, y) => x + y) / 3;
    for (const c of cargas)
      expect(Math.abs(c - promedio) / promedio).toBeLessThanOrEqual(0.1);
  });
});

describe('cronograma', () => {
  const jornada = {
    inicio: '07:00',
    fin: '16:00',
    almuerzo: { activo: true, inicio: '12:00', minutos: 60 },
    fechaInicio: '2026-12-18',
    sinFinDeSemana: true,
  };

  it('salta fines de semana', () => {
    expect(diaDeTrabajo('2026-12-18', 1, true).fecha).toBe('2026-12-21');
    expect(diaDeTrabajo('2026-12-19', 0, true).etiqueta).toBe(
      'Lunes, 21 de diciembre',
    );
  });

  it('pasa al día siguiente cuando no cabe el regreso, con almuerzo', () => {
    const viaje = [
      [0, 30, 30, 30],
      [30, 0, 10, 10],
      [30, 10, 0, 10],
      [30, 10, 10, 0],
    ];
    const dias = armarCronograma(
      [0, 1, 2],
      [1, 2, 3],
      viaje,
      [180, 180, 180],
      jornada,
    );
    expect(dias).toHaveLength(2);
    expect(dias[0]!.paradas.map(p => p.grupo)).toEqual([0, 1]);
    expect(dias[0]!.almuerzo).toEqual({ inicio: 720, fin: 780 });
    expect(dias[0]!.regreso).toBeLessThanOrEqual(16 * 60);
    expect(dias[1]!.fecha).toBe('2026-12-21');
  });

  it('un grupo más largo que la jornada va solo y se marca', () => {
    const viaje = [
      [0, 30],
      [30, 0],
    ];
    const dias = armarCronograma([0], [1], viaje, [900], jornada);
    expect(dias[0]!.excede).toBe(true);
  });
});

describe('plan completo', () => {
  const config: ConfigPlan = {
    bases: [{ nombre: 'Base 1', lat: 15.488, lon: -87.98, cuadrillas: 2 }],
    automatico: false,
    diasObjetivo: 1,
    maxCuadrillas: 10,
    valorPrincipal: 'Transformador',
    minutosPorGrupo: 2,
    minutosPorPunto: 0,
    minutosPorUnidad: [2.5],
    factorTrafico: 1.5,
    caminataConMotor: true,
    trazados: true,
    jornada: {
      inicio: '07:00',
      fin: '16:00',
      almuerzo: { activo: true, inicio: '12:00', minutos: 60 },
      fechaInicio: '2026-12-18',
      sinFinDeSemana: true,
    },
  };

  it('genera cuadrillas con totales que cuadran con el archivo', async () => {
    const { encabezados, filas } = separarEncabezados(leerCsv(CSV));
    const mapeo = asignarRol(sugerirRoles(encabezados), 3, 'sumar');
    const { puntos } = construirPuntos(filas, mapeo);
    const plan = await generarPlan(puntos, config, proveedorEstimado);
    expect(plan.cuadrillas).toHaveLength(2);
    expect(plan.sumas).toEqual([11]);
    expect(plan.cuadrillas.reduce((s, c) => s + c.sumas[0]!, 0)).toBe(11);
    expect(plan.cuadrillas.reduce((s, c) => s + c.puntos, 0)).toBe(5);
    const tr1 = plan.grupos.find(g => g.clave === 'TR-1')!;
    expect(tr1.ordenCaminata[0]).toBe(tr1.principal);
    expect(tr1.servicioMin).toBeGreaterThan(2 + 6 * 2.5);
  });

  it('en automático elige cuántas cuadrillas para terminar a tiempo', async () => {
    const puntos = Array.from({ length: 40 }, (_, i) => ({
      fila: i + 1,
      id: `P${i}`,
      nombre: '',
      lat: 15.4 + (i % 8) * 0.01,
      lon: -88 + Math.floor(i / 8) * 0.01,
      grupo: '',
      tipo: '',
      tiempoMin: 60,
      sumas: [],
      mostrar: [],
    }));
    const plan = await generarPlan(
      puntos,
      {
        ...config,
        automatico: true,
        diasObjetivo: 2,
        valorPrincipal: '',
        minutosPorUnidad: [],
      },
      proveedorEstimado,
    );
    expect(plan.dias).toBeLessThanOrEqual(2);
    expect(plan.cuadrillas.length).toBeGreaterThanOrEqual(3);
  });

  it('trabaja con 100 cuadrillas fijas o calculadas', async () => {
    const puntos = Array.from({ length: 600 }, (_, i) => ({
      fila: i + 1,
      id: `P${i}`,
      nombre: '',
      lat: 15.3 + (i % 40) * 0.008,
      lon: -88.1 + Math.floor(i / 40) * 0.008,
      grupo: '',
      tipo: '',
      tiempoMin: 45,
      sumas: [],
      mostrar: [],
    }));
    const base = {
      ...config,
      valorPrincipal: '',
      minutosPorUnidad: [],
      trazados: false,
      maxCuadrillas: MAX_CUADRILLAS,
    };
    const fijas = await generarPlan(
      puntos,
      {
        ...base,
        bases: [{ ...config.bases[0]!, cuadrillas: MAX_CUADRILLAS }],
      },
      proveedorEstimado,
    );
    expect(fijas.cuadrillas).toHaveLength(100);
    expect(fijas.cuadrillas.reduce((s, c) => s + c.puntos, 0)).toBe(600);
    expect(fijas.cuadrillas.at(-1)!.nombre).toBe('Cuadrilla CV');
    // 80 puntos de 5 horas: cada cuadrilla hace uno por día.
    const largos = puntos.slice(0, 80).map(p => ({ ...p, tiempoMin: 300 }));
    const auto = await generarPlan(
      largos,
      { ...base, automatico: true, diasObjetivo: 1 },
      proveedorEstimado,
    );
    expect(auto.cuadrillas).toHaveLength(80);
    expect(auto.dias).toBe(1);
  }, 120_000);

  // Dos zonas: SPS (15.50, -88.00) y Puerto Cortés (15.84, -87.94).
  const zona = (n: number, lat: number, lon: number, desde: number) =>
    Array.from({ length: n }, (_, i) => ({
      fila: desde + i + 1,
      id: `P${desde + i}`,
      nombre: '',
      lat: lat + (i % 5) * 0.004,
      lon: lon + Math.floor(i / 5) * 0.004,
      grupo: '',
      tipo: '',
      tiempoMin: 30,
      sumas: [],
      mostrar: [],
    }));
  const sps = { nombre: 'SPS', lat: 15.5, lon: -88.02, cuadrillas: 2 };
  const cortes = { nombre: 'Cortés', lat: 15.845, lon: -87.95, cuadrillas: 1 };

  it('con varias bases, cada cuadrilla sale de la base cercana a sus puntos', async () => {
    const puntos = [...zona(20, 15.5, -88, 0), ...zona(10, 15.84, -87.94, 20)];
    const plan = await generarPlan(
      puntos,
      {
        ...config,
        bases: [sps, cortes],
        valorPrincipal: '',
        minutosPorUnidad: [],
      },
      proveedorEstimado,
    );
    expect(plan.bases).toHaveLength(2);
    expect(plan.cuadrillas.filter(c => c.base === 0)).toHaveLength(2);
    expect(plan.cuadrillas.filter(c => c.base === 1)).toHaveLength(1);
    for (const g of plan.grupos) {
      const base = plan.cuadrillas[g.cuadrilla]!.base;
      expect(base).toBe(g.puntos[0]!.lat > 15.7 ? 1 : 0);
    }
    expect(plan.cuadrillas.reduce((s, c) => s + c.puntos, 0)).toBe(30);
  });

  it('ninguna cuadrilla cruza al territorio de otra base aunque esa base tenga poca gente', async () => {
    // Casi todo está cerca de Cortés, que solo tiene 1 de 3 cuadrillas.
    const puntos = [...zona(45, 15.84, -87.94, 0), ...zona(5, 15.5, -88, 45)];
    const plan = await generarPlan(
      puntos,
      {
        ...config,
        bases: [sps, cortes],
        valorPrincipal: '',
        minutosPorUnidad: [],
      },
      proveedorEstimado,
    );
    for (const g of plan.grupos) {
      const base = plan.cuadrillas[g.cuadrilla]!.base;
      expect(base).toBe(g.puntos[0]!.lat > 15.7 ? 1 : 0);
    }
    expect(plan.avisos.join(' ')).toMatch(
      /Cortés termina en \d+ días y SPS en 1: para equilibrar, pase cuadrillas de SPS a Cortés/,
    );
  });

  it('los puntos de frontera pasan a la base con espacio', () => {
    // Base A con 1 cuadrilla y B con 1; A tiene 6 puntos y B ninguno, pero
    // 2 están justo a medio camino entre las dos.
    const a = { nombre: 'A', lat: 15.5, lon: -88, cuadrillas: 1 };
    const b = { nombre: 'B', lat: 15.5, lon: -87.9, cuadrillas: 1 };
    const lugares = [
      ...Array.from({ length: 4 }, () => ({
        lat: 15.5,
        lon: -88.01,
        carga: 10,
      })),
      { lat: 15.5, lon: -87.951, carga: 10 },
      { lat: 15.501, lon: -87.951, carga: 10 },
    ];
    const r = asignarBases(lugares, [a, b], false);
    expect(r.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(r.slice(4)).toEqual([1, 1]);
  });

  it('en automático calcula las cuadrillas de cada base', async () => {
    const puntos = [...zona(30, 15.5, -88, 0), ...zona(5, 15.84, -87.94, 30)];
    const plan = await generarPlan(
      puntos,
      {
        ...config,
        bases: [sps, cortes],
        automatico: true,
        diasObjetivo: 1,
        valorPrincipal: '',
        minutosPorUnidad: [],
      },
      proveedorEstimado,
    );
    const enSps = plan.cuadrillas.filter(c => c.base === 0).length;
    const enCortes = plan.cuadrillas.filter(c => c.base === 1).length;
    expect(enSps).toBeGreaterThan(enCortes);
    expect(enCortes).toBeGreaterThanOrEqual(1);
    expect(plan.dias).toBeLessThanOrEqual(1);
    expect(plan.avisos.join(' ')).toMatch(/en SPS.*en Cortés/);
  });

  it('elige la base por tiempo de manejo, no por línea recta', () => {
    // En línea recta el punto queda más cerca de A (montaña de por medio),
    // pero por carretera se llega antes desde B.
    const a = { nombre: 'A', lat: 15.5, lon: -88, cuadrillas: 1 };
    const b = { nombre: 'B', lat: 15.8, lon: -87.9, cuadrillas: 1 };
    const lugares = [{ lat: 15.6, lon: -88, carga: 10 }];
    expect(asignarBases(lugares, [a, b], false)).toEqual([0]);
    expect(asignarBases(lugares, [a, b], false, [[70, 25]])).toEqual([1]);
  });

  it('una base con poco trabajo toma puntos de frontera de la vecina', () => {
    // A: 1 cuadrilla con 6 puntos propios; B: 1 cuadrilla con 1 punto.
    // Los 2 de frontera quedan a 20 y 26 minutos (dentro del +50 %).
    const a = { nombre: 'A', lat: 15.5, lon: -88, cuadrillas: 1 };
    const b = { nombre: 'B', lat: 15.3, lon: -88.4, cuadrillas: 1 };
    const lugares = Array.from({ length: 7 }, () => ({
      lat: 15.4,
      lon: -88.2,
      carga: 30,
    }));
    const minutos = [
      [5, 60],
      [5, 60],
      [5, 60],
      [5, 60],
      [20, 26],
      [20, 28],
      [50, 5],
    ];
    const r = asignarBases(lugares, [a, b], false, minutos);
    expect(r).toEqual([0, 0, 0, 0, 1, 1, 1]);
  });
});

describe('edición en el mapa', () => {
  it('dentroDePoligono', () => {
    const cuadro: [number, number][] = [
      [15, -88],
      [15, -87],
      [16, -87],
      [16, -88],
    ];
    expect(dentroDePoligono(15.5, -87.5, cuadro)).toBe(true);
    expect(dentroDePoligono(16.5, -87.5, cuadro)).toBe(false);
  });

  const puntos = Array.from({ length: 12 }, (_, i) => ({
    fila: i + 1,
    id: `P${i}`,
    nombre: '',
    lat: 15.45 + (i % 4) * 0.01,
    lon: -88 + Math.floor(i / 4) * 0.01,
    grupo: '',
    tipo: '',
    tiempoMin: 20,
    sumas: [i + 1],
    mostrar: [],
  }));
  const conf: ConfigPlan = {
    bases: [{ nombre: 'Base', lat: 15.48, lon: -87.98, cuadrillas: 2 }],
    automatico: false,
    diasObjetivo: 1,
    maxCuadrillas: 10,
    valorPrincipal: '',
    minutosPorGrupo: 0,
    minutosPorPunto: 0,
    minutosPorUnidad: [0],
    factorTrafico: 1.5,
    caminataConMotor: false,
    trazados: false,
    jornada: {
      inicio: '07:00',
      fin: '16:00',
      almuerzo: { activo: false, inicio: '12:00', minutos: 60 },
      fechaInicio: '2026-12-21',
      sinFinDeSemana: true,
    },
  };

  it('quitar paradas las saca del recorrido y de los totales', async () => {
    const plan = await generarPlan(puntos, conf, proveedorEstimado);
    const quitar = plan.cuadrillas[0]!.grupos.slice(0, 2);
    const nuevo = await reorganizarPlan(
      plan,
      { tipo: 'quitar', grupos: quitar },
      conf,
      proveedorEstimado,
    );
    const enRutas = nuevo.cuadrillas.flatMap(c =>
      c.dias.flatMap(d => d.paradas.map(p => p.grupo)),
    );
    expect(enRutas).toHaveLength(10);
    for (const g of quitar) {
      expect(enRutas).not.toContain(g);
      expect(nuevo.grupos[g]!.quitado).toBe(true);
    }
    const quitadoSuma = quitar.reduce(
      (s, g) => s + plan.grupos[g]!.sumas[0]!,
      0,
    );
    expect(nuevo.sumas[0]).toBe(78 - quitadoSuma);
    // La otra cuadrilla no se recalcula.
    expect(nuevo.cuadrillas[1]).toBe(plan.cuadrillas[1]);
  });

  it('mover paradas a otra cuadrilla recalcula las dos', async () => {
    const plan = await generarPlan(puntos, conf, proveedorEstimado);
    const mover = plan.cuadrillas[0]!.grupos.slice(0, 3);
    const nuevo = await reorganizarPlan(
      plan,
      { tipo: 'mover', grupos: mover, cuadrilla: 1 },
      conf,
      proveedorEstimado,
    );
    expect(nuevo.cuadrillas[0]!.puntos).toBe(plan.cuadrillas[0]!.puntos - 3);
    expect(nuevo.cuadrillas[1]!.puntos).toBe(plan.cuadrillas[1]!.puntos + 3);
    const de1 = nuevo.cuadrillas[1]!.dias.flatMap(d =>
      d.paradas.map(p => p.grupo),
    );
    for (const g of mover) {
      expect(de1).toContain(g);
      expect(nuevo.grupos[g]!.cuadrilla).toBe(1);
    }
    expect(nuevo.sumas).toEqual(plan.sumas);
    // Y un quitado se puede devolver moviéndolo a una cuadrilla.
    const sinUno = await reorganizarPlan(
      nuevo,
      { tipo: 'quitar', grupos: [mover[0]!] },
      conf,
      proveedorEstimado,
    );
    const devuelto = await reorganizarPlan(
      sinUno,
      { tipo: 'mover', grupos: [mover[0]!], cuadrilla: 0 },
      conf,
      proveedorEstimado,
    );
    expect(devuelto.grupos[mover[0]!]!.quitado).toBe(false);
    expect(devuelto.sumas).toEqual(plan.sumas);
  });

  it('marca las cuadrillas en línea recta y reintentar las corrige', async () => {
    // Motor «real»: mismos números, pero responde (no estimado).
    let consultas = 0;
    const real: ProveedorRuteo = {
      async matriz(modo, pts) {
        consultas++;
        return {
          ...(await proveedorEstimado.matriz(modo, pts)),
          estimada: false,
        };
      },
      async tiempos(modo, o, d) {
        return {
          ...(await proveedorEstimado.tiempos(modo, o, d)),
          estimada: false,
        };
      },
      async trazado(modo, pts) {
        return {
          ...(await proveedorEstimado.trazado(modo, pts)),
          estimado: false,
        };
      },
    };
    const c = { ...conf, trazados: true };
    const caido = await generarPlan(puntos, c, proveedorEstimado);
    expect(caido.cuadrillas.every(x => x.tiemposEstimados)).toBe(true);
    expect(caido.cuadrillas.every(x => x.trazadoEstimado)).toBe(true);

    const arreglado = await reintentarEstimadas(caido, c, real);
    expect(arreglado.cuadrillas.some(x => x.tiemposEstimados)).toBe(false);
    expect(arreglado.cuadrillas.some(x => x.trazadoEstimado)).toBe(false);
    // Las mismas paradas en cada cuadrilla, solo se rehízo el cálculo.
    for (const x of arreglado.cuadrillas)
      expect([...x.grupos].sort()).toEqual(
        [...caido.cuadrillas[x.indice]!.grupos].sort(),
      );

    // Sin nada estimado, reintentar no consulta al motor.
    consultas = 0;
    await reintentarEstimadas(arreglado, c, real);
    expect(consultas).toBe(0);
  });
});
