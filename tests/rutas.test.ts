import { describe, expect, it } from 'vitest';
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
  type ConfigPlan,
} from '../shared/rutas/planificar';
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
    base: { lat: 15.488, lon: -87.98 },
    cuadrillas: 2,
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
        cuadrillas: 0,
        diasObjetivo: 2,
        valorPrincipal: '',
        minutosPorUnidad: [],
      },
      proveedorEstimado,
    );
    expect(plan.dias).toBeLessThanOrEqual(2);
    expect(plan.cuadrillas.length).toBeGreaterThanOrEqual(3);
  });
});
