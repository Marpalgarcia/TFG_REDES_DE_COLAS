import { describe, expect, it } from 'vitest';
import { BULLETIN_PROBLEMS } from '../src/data/bulletinProblems.ts';
import type { QueueingNetwork } from '../src/models/index.ts';
import { buildComparisonMetrics } from '../src/ui/comparePanel.ts';
import {
  escapeHtml,
  formatNumber,
  formatPercent,
  formatTime,
  inputValueToSeconds,
  secondsToInputValue,
  utilizationColor,
} from '../src/ui/mathFormat.ts';
import {
  cloneNetwork,
  convertNetworkMode,
  createAppStore,
  createDefaultStation,
  evaluateScenario,
  loadExampleNetwork,
} from '../src/ui/state.ts';

describe('Utilidades de formateo matemático (mathFormat)', () => {
  it('escapa caracteres HTML especiales', () => {
    expect(escapeHtml('<script>"a" & \'b\'</script>')).toBe(
      '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;',
    );
  });

  it('formatea números, tiempos y porcentajes en s y ms', () => {
    expect(formatNumber(null)).toBe('—');
    expect(formatNumber(1e-15)).toBe('0');
    expect(formatNumber(0.123456, 3)).toBe('0.123');
    expect(formatTime(0.025, 's', 3)).toBe('0.025 s');
    expect(formatTime(0.025, 'ms', 2)).toBe('25 ms');
    expect(secondsToInputValue(0.012, 'ms')).toBe(12);
    expect(inputValueToSeconds(12, 'ms')).toBeCloseTo(0.012, 10);
    expect(formatPercent(0.625, 1)).toBe('62.5 %');
  });

  it('asigna colores correctos según utilización y tipo de estación', () => {
    expect(utilizationColor(0.5, false)).toBe('#12784a');
    expect(utilizationColor(0.7, false)).toBe('#ca8a04');
    expect(utilizationColor(0.9, false)).toBe('#d97706');
    expect(utilizationColor(1.0, false)).toBe('#b91c1c');
    expect(utilizationColor(2.5, true)).toBe('#0f568b');
  });
});

describe('Estado reactivo y transformaciones de red (state)', () => {
  it('normaliza redes en milisegundos a segundos al clonar', () => {
    const netMs: QueueingNetwork = {
      version: '1.0',
      tipo: 'cerrada',
      metadatos: { nombre: 'Prueba ms', unidadTiempo: 'ms' },
      parametros: { subtipo: 'interactiva', numeroTrabajos: 5, tiempoReflexion: 2000 },
      estaciones: [
        {
          id: 'cpu',
          nombre: 'CPU',
          tipoServidor: 'unico',
          numeroServidores: 1,
          razonVisita: 4,
          tiempoServicio: 25,
        },
      ],
    };

    const normalized = cloneNetwork(netMs);
    expect(normalized.metadatos?.unidadTiempo).toBe('s');
    expect(normalized.tipo === 'cerrada' && normalized.parametros.tiempoReflexion).toBeCloseTo(2, 10);
    expect(normalized.estaciones[0].tiempoServicio).toBeCloseTo(0.025, 10);
  });

  it('carga correctamente los dos ejemplos XML integrados', () => {
    const open = loadExampleNetwork('abierta');
    const closed = loadExampleNetwork('cerrada');

    expect(open.tipo).toBe('abierta');
    expect(open.estaciones.length).toBeGreaterThanOrEqual(3);
    expect(closed.tipo).toBe('cerrada');
    expect(closed.tipo === 'cerrada' && closed.parametros.numeroTrabajos).toBe(2);
  });

  it('convierte modos de red conservando estaciones y genera IDs únicos', () => {
    const open = loadExampleNetwork('abierta');
    const batch = convertNetworkMode(open, 'cerrada_batch');
    expect(batch.tipo).toBe('cerrada');
    expect(batch.tipo === 'cerrada' && batch.parametros.subtipo).toBe('batch');
    expect(batch.tipo === 'cerrada' && batch.parametros.tiempoReflexion).toBe(0);
    expect(batch.estaciones).toHaveLength(open.estaciones.length);

    const interactive = convertNetworkMode(batch, 'cerrada_interactiva');
    expect(interactive.tipo === 'cerrada' && interactive.parametros.subtipo).toBe('interactiva');
    expect(interactive.tipo === 'cerrada' && interactive.parametros.tiempoReflexion).toBeGreaterThan(0);

    const newSt = createDefaultStation(open.estaciones);
    expect(open.estaciones.some((s) => s.id === newSt.id)).toBe(false);
  });

  it('gestiona Escenario A, duplicación a B, validación y leyes operacionales en el store', () => {
    const store = createAppStore('abierta');
    expect(store.getState().scenarioA.result?.tipo).toBe('abierta');
    expect(store.getState().scenarioB).toBeNull();

    store.setActiveTab('comparar');
    expect(store.getState().scenarioB).not.toBeNull();
    expect(store.getState().scenarioB?.result?.tipo).toBe('abierta');

    // Forzar saturación en A y comprobar diagnóstico sin lanzar excepción
    const saturated = cloneNetwork(store.getState().scenarioA.network);
    if (saturated.tipo === 'abierta') {
      saturated.parametros.tasaLlegada = 100;
    }
    const satEval = evaluateScenario(saturated);
    expect(satEval.errors).toHaveLength(0);
    expect(satEval.result?.tipo === 'abierta' && !satEval.result.estable).toBe(true);

    // Entrada inválida devuelve errores legibles
    const invalid = cloneNetwork(store.getState().scenarioA.network);
    invalid.estaciones[0].tiempoServicio = -1;
    const invEval = evaluateScenario(invalid);
    expect(invEval.result).toBeNull();
    expect(invEval.errors.length).toBeGreaterThan(0);

    // Leyes operacionales válidas e inconsistentes
    store.setOperationalInput({
      T: 300,
      N0: 20,
      asumirEquilibrioFlujo: true,
      estaciones: [{ id: 'cpu', nombre: 'CPU', Bi: 210, Ci: 600, V: 6 }],
    });
    expect(store.getState().operationalError).toBeNull();
    expect(store.getState().operationalResult?.pasos.length).toBeGreaterThan(0);
  });
});

describe('Métricas comparativas Escenario A vs. B (comparePanel)', () => {
  it('detecta mejora cuando se reduce el tiempo de servicio del cuello de botella', () => {
    const netA = loadExampleNetwork('cerrada');
    const netB = cloneNetwork(netA);
    // Mejorar Disco 2 (cuello de botella en red_cerrada_interactiva.xml)
    const disco2 = netB.estaciones.find((s) => s.id === 'disco2');
    if (disco2) {
      disco2.tiempoServicio = 0.015;
    }

    const metrics = buildComparisonMetrics(evaluateScenario(netA), evaluateScenario(netB), 's');
    const r0Row = metrics.find((m) => m.label.includes('R₀'));
    const x0Row = metrics.find((m) => m.label.includes('Productividad'));
    const ntRow = metrics.find((m) => m.label.includes('saturación'));

    expect(r0Row?.isImprovement).toBe(true);
    expect(x0Row?.isImprovement).toBe(true);
    expect(ntRow).toBeDefined();
  });
});

describe('Estado inicial vacío y catálogo de problemas del boletín', () => {
  it('inicia la aplicación vacía tanto en el simulador como en leyes operacionales', () => {
    const store = createAppStore('empty');
    const state = store.getState();

    expect(state.scenarioA.isEmpty).toBe(true);
    expect(state.scenarioA.result).toBeNull();
    expect(state.scenarioA.errors).toHaveLength(0);
    expect(state.operationalEmpty).toBe(true);
    expect(state.operationalResult).toBeNull();
    expect(state.operationalError).toBeNull();
  });

  it('contiene los 10 problemas resueltos del boletín y sus modelos evalúan sin errores', () => {
    const solved = BULLETIN_PROBLEMS.filter((p) => p.origen === 'resuelto');
    expect(solved.map((p) => p.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    const store = createAppStore('empty');
    for (const prob of BULLETIN_PROBLEMS) {
      if (prob.redAsociada) {
        const evalA = evaluateScenario(prob.redAsociada);
        expect(evalA.errors).toHaveLength(0);
        expect(evalA.result).not.toBeNull();
      }
      if (prob.redComparadaB) {
        const evalB = evaluateScenario(prob.redComparadaB);
        expect(evalB.errors).toHaveLength(0);
        expect(evalB.result).not.toBeNull();
      }
      if (prob.casoOperacional) {
        store.loadBulletinProblem(prob.numero, 'leyes');
        expect(store.getState().operationalError).toBeNull();
        expect(store.getState().operationalResult).not.toBeNull();
      }
    }

    store.loadBulletinProblem(6, 'comparar');
    expect(store.getState().activeTab).toBe('comparar');
    expect(store.getState().scenarioA.result?.tipo).toBe('cerrada');
    expect(store.getState().scenarioB?.result?.tipo).toBe('cerrada');

    store.resetSimulatorToEmpty();
    expect(store.getState().scenarioA.isEmpty).toBe(true);
    store.resetOperationalToEmpty();
    expect(store.getState().operationalEmpty).toBe(true);
  });
});
