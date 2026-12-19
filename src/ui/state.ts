import { BULLETIN_PROBLEMS } from '../data/bulletinProblems.ts';
import redAbiertaXml from '../../examples/red_abierta.xml?raw';
import redCerradaXml from '../../examples/red_cerrada_interactiva.xml?raw';
import {
  solveClosedNetworkMVA,
  solveOpenNetwork,
  solveOperationalSystem,
} from '../engine/index.ts';
import type {
  BulletinProblem,
  ClosedNetworkResult,
  OpenNetworkResult,
  OperationalLawsResult,
  OperationalSystemInput,
  QueueingNetwork,
  ServiceStation,
  TimeUnit,
} from '../models/index.ts';
import { NetworkValidationError, fromXML, validateQueueingNetwork } from '../persistence/index.ts';

export type AppModeTab = 'simulador' | 'comparar' | 'leyes';
export type ResultsSubTab = 'resumen' | 'leyes' | 'mva';
export type ExampleKey = 'abierta' | 'cerrada';
export type InitialStoreMode = ExampleKey | 'empty';

export type SimulationResult = OpenNetworkResult | ClosedNetworkResult;

export interface ScenarioEvaluation {
  network: QueueingNetwork;
  result: SimulationResult | null;
  errors: string[];
  isEmpty?: boolean;
}

export interface AppState {
  activeTab: AppModeTab;
  resultsSubTab: ResultsSubTab;
  displayUnit: TimeUnit;
  activeProblem: BulletinProblem | null;
  scenarioA: ScenarioEvaluation;
  scenarioB: ScenarioEvaluation | null;
  statusMessage: { type: 'info' | 'ok' | 'danger'; text: string } | null;
  operationalInput: OperationalSystemInput;
  operationalResult: OperationalLawsResult | null;
  operationalError: string | null;
  operationalEmpty: boolean;
}

/**
 * Clona profundamente una definición de red de colas y normaliza sus parámetros
 * internos en segundos para operar de forma homogénea.
 */
export function cloneNetwork(network: QueueingNetwork): QueueingNetwork {
  const cloned = JSON.parse(JSON.stringify(network)) as QueueingNetwork;
  if (cloned.metadatos?.unidadTiempo === 'ms') {
    if (cloned.tipo === 'abierta') {
      cloned.parametros.tasaLlegada *= 1000;
    } else {
      cloned.parametros.tiempoReflexion /= 1000;
    }
    cloned.estaciones = cloned.estaciones.map((st) => ({
      ...st,
      tiempoServicio: st.tiempoServicio / 1000,
    }));
    cloned.metadatos.unidadTiempo = 's';
  }
  return cloned;
}

/**
 * Carga uno de los modelos de ejemplo incluidos en `examples/` mediante `fromXML`.
 */
export function loadExampleNetwork(key: ExampleKey): QueueingNetwork {
  const xml = key === 'abierta' ? redAbiertaXml : redCerradaXml;
  return cloneNetwork(fromXML(xml));
}

/**
 * Crea una red vacía sin rellenar para el modo libre inicial.
 */
export function createEmptyNetwork(
  mode: 'abierta' | 'cerrada_batch' | 'cerrada_interactiva' = 'abierta',
): QueueingNetwork {
  const emptyStation: ServiceStation = {
    id: 'estacion_1',
    nombre: '',
    tipoServidor: 'unico',
    numeroServidores: 1,
    razonVisita: Number.NaN,
    tiempoServicio: Number.NaN,
  };

  if (mode === 'abierta') {
    return {
      version: '1.0',
      tipo: 'abierta',
      metadatos: { nombre: '', unidadTiempo: 's' },
      parametros: { tasaLlegada: Number.NaN },
      estaciones: [emptyStation],
    };
  }

  return {
    version: '1.0',
    tipo: 'cerrada',
    metadatos: { nombre: '', unidadTiempo: 's' },
    parametros: {
      subtipo: mode === 'cerrada_batch' ? 'batch' : 'interactiva',
      numeroTrabajos: Number.NaN,
      tiempoReflexion: mode === 'cerrada_batch' ? 0 : Number.NaN,
    },
    estaciones: [emptyStation],
  };
}

/**
 * Comprueba si una red está completamente vacía (sin datos numéricos introducidos).
 */
export function isNetworkEmpty(network: QueueingNetwork): boolean {
  const mainParamEmpty =
    network.tipo === 'abierta'
      ? !Number.isFinite(network.parametros.tasaLlegada)
      : !Number.isFinite(network.parametros.numeroTrabajos) &&
        (network.parametros.subtipo === 'batch' || !Number.isFinite(network.parametros.tiempoReflexion));

  const stationsEmpty = network.estaciones.every(
    (st) =>
      st.nombre.trim() === '' &&
      !Number.isFinite(st.razonVisita) &&
      !Number.isFinite(st.tiempoServicio),
  );

  return mainParamEmpty && stationsEmpty;
}

/**
 * Valida y resuelve una red de colas sin lanzar excepciones hacia la UI.
 */
export function evaluateScenario(network: QueueingNetwork): ScenarioEvaluation {
  const cloned = cloneNetwork(network);
  if (isNetworkEmpty(cloned)) {
    return { network: cloned, result: null, errors: [], isEmpty: true };
  }
  try {
    validateQueueingNetwork(cloned);
    const result =
      cloned.tipo === 'abierta' ? solveOpenNetwork(cloned) : solveClosedNetworkMVA(cloned);
    return { network: cloned, result, errors: [], isEmpty: false };
  } catch (err) {
    if (err instanceof NetworkValidationError) {
      return { network: cloned, result: null, errors: err.errors, isEmpty: false };
    }
    const message = err instanceof Error ? err.message : String(err);
    return { network: cloned, result: null, errors: [message], isEmpty: false };
  }
}

export function isOperationalInputEmpty(input: OperationalSystemInput): boolean {
  const sysKeys: Array<keyof OperationalSystemInput> = [
    'T',
    'A0',
    'C0',
    'lambda0',
    'tau0',
    'X0',
    'R0',
    'N0',
    'NT',
    'Z',
    'Nz',
  ];
  const hasSys = sysKeys.some((k) => {
    const v = input[k];
    return typeof v === 'number' && Number.isFinite(v);
  });
  if (hasSys) return false;

  const stations = input.estaciones ?? [];
  return stations.every((st) => {
    const stKeys = ['Ai', 'Ci', 'Bi', 'lambda', 'tau', 'X', 'U', 'S', 'W', 'R', 'Q', 'N', 'V', 'D'] as const;
    return stKeys.every((k) => !Number.isFinite(st[k]));
  });
}

/**
 * Evalúa la entrada del módulo independiente de leyes operacionales.
 */
export function evaluateOperationalInput(input: OperationalSystemInput): {
  result: OperationalLawsResult | null;
  error: string | null;
  isEmpty: boolean;
} {
  if (isOperationalInputEmpty(input)) {
    return { result: null, error: null, isEmpty: true };
  }
  try {
    const result = solveOperationalSystem(input);
    return { result, error: null, isEmpty: false };
  } catch (err) {
    return {
      result: null,
      error: err instanceof Error ? err.message : String(err),
      isEmpty: false,
    };
  }
}

/**
 * Crea una nueva estación de servicio con identificador único.
 */
export function createDefaultStation(existing: ServiceStation[]): ServiceStation {
  let index = existing.length + 1;
  const used = new Set(existing.map((s) => s.id));
  while (used.has(`estacion_${index}`)) {
    index += 1;
  }
  return {
    id: `estacion_${index}`,
    nombre: `Disco ${index}`,
    tipoServidor: 'unico',
    numeroServidores: 1,
    razonVisita: 2,
    tiempoServicio: 0.02,
  };
}

/**
 * Cambia el tipo/subtipo de red conservando las estaciones actuales.
 */
export function convertNetworkMode(
  network: QueueingNetwork,
  mode: 'abierta' | 'cerrada_batch' | 'cerrada_interactiva',
): QueueingNetwork {
  const estaciones = network.estaciones.map((st) => ({ ...st }));
  const metadatos = network.metadatos ? { ...network.metadatos } : undefined;

  const prevIsEmpty = isNetworkEmpty(network);

  if (mode === 'abierta') {
    return {
      version: '1.0',
      tipo: 'abierta',
      ...(metadatos ? { metadatos } : {}),
      parametros: {
        tasaLlegada:
          network.tipo === 'abierta'
            ? network.parametros.tasaLlegada
            : prevIsEmpty
              ? Number.NaN
              : 5,
      },
      estaciones,
    };
  }

  const prevNT =
    network.tipo === 'cerrada'
      ? network.parametros.numeroTrabajos
      : prevIsEmpty
        ? Number.NaN
        : 10;
  const prevZ =
    network.tipo === 'cerrada'
      ? network.parametros.tiempoReflexion
      : prevIsEmpty
        ? Number.NaN
        : 4;

  if (mode === 'cerrada_batch') {
    return {
      version: '1.0',
      tipo: 'cerrada',
      ...(metadatos ? { metadatos } : {}),
      parametros: {
        subtipo: 'batch',
        numeroTrabajos: prevNT,
        tiempoReflexion: 0,
      },
      estaciones,
    };
  }

  return {
    version: '1.0',
    tipo: 'cerrada',
    ...(metadatos ? { metadatos } : {}),
    parametros: {
      subtipo: 'interactiva',
      numeroTrabajos: prevNT,
      tiempoReflexion: prevIsEmpty ? Number.NaN : prevZ > 0 ? prevZ : 4,
    },
    estaciones,
  };
}

export const EMPTY_OPERATIONAL_INPUT: OperationalSystemInput = {
  asumirEquilibrioFlujo: true,
  toleranciaEquilibrio: 0.05,
  estaciones: [
    {
      id: 'dispositivo_1',
      nombre: 'Dispositivo',
      tipoServidor: 'unico',
    },
  ],
};

export interface AppStore {
  getState: () => AppState;
  subscribe: (listener: (state: AppState) => void) => () => void;
  setActiveTab: (tab: AppModeTab) => void;
  setResultsSubTab: (subTab: ResultsSubTab) => void;
  setDisplayUnit: (unit: TimeUnit) => void;
  setScenarioANetwork: (network: QueueingNetwork, keepProblem?: boolean) => void;
  setScenarioBNetwork: (network: QueueingNetwork) => void;
  duplicateAToB: () => void;
  clearScenarioB: () => void;
  loadExampleIntoA: (key: ExampleKey) => void;
  loadBulletinProblem: (problemNumber: number, targetTab?: AppModeTab, subcaseIdx?: number) => void;
  resetSimulatorToEmpty: () => void;
  resetOperationalToEmpty: () => void;
  setStatusMessage: (msg: AppState['statusMessage']) => void;
  setOperationalInput: (input: OperationalSystemInput) => void;
}

/**
 * Crea el almacén de estado reactivo de la aplicación.
 */
export function createAppStore(initialMode: InitialStoreMode = 'empty'): AppStore {
  const initialNetwork =
    initialMode === 'empty' ? createEmptyNetwork('abierta') : loadExampleNetwork(initialMode);
  const initialOpInput: OperationalSystemInput = JSON.parse(JSON.stringify(EMPTY_OPERATIONAL_INPUT));
  const opEval = evaluateOperationalInput(initialOpInput);

  let state: AppState = {
    activeTab: 'simulador',
    resultsSubTab: 'resumen',
    displayUnit: 's',
    activeProblem: null,
    scenarioA: evaluateScenario(initialNetwork),
    scenarioB: null,
    statusMessage: null,
    operationalInput: initialOpInput,
    operationalResult: opEval.result,
    operationalError: opEval.error,
    operationalEmpty: opEval.isEmpty,
  };

  const listeners = new Set<(next: AppState) => void>();

  const emit = (): void => {
    for (const listener of listeners) {
      listener(state);
    }
  };

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setActiveTab: (tab) => {
      if (tab === 'comparar' && state.scenarioB === null) {
        const clonedB = cloneNetwork(state.scenarioA.network);
        if (clonedB.metadatos) {
          clonedB.metadatos.nombre = `${clonedB.metadatos.nombre} (Escenario B)`;
        }
        state = {
          ...state,
          activeTab: tab,
          scenarioB: evaluateScenario(clonedB),
        };
      } else {
        state = { ...state, activeTab: tab };
      }
      emit();
    },
    setResultsSubTab: (subTab) => {
      state = { ...state, resultsSubTab: subTab };
      emit();
    },
    setDisplayUnit: (unit) => {
      state = { ...state, displayUnit: unit };
      emit();
    },
    setScenarioANetwork: (network, keepProblem = false) => {
      state = {
        ...state,
        activeProblem: keepProblem ? state.activeProblem : null,
        scenarioA: evaluateScenario(network),
      };
      emit();
    },
    setScenarioBNetwork: (network) => {
      state = {
        ...state,
        scenarioB: evaluateScenario(network),
      };
      emit();
    },
    duplicateAToB: () => {
      const clonedB = cloneNetwork(state.scenarioA.network);
      if (clonedB.metadatos) {
        clonedB.metadatos.nombre = clonedB.metadatos.nombre
          ? `${clonedB.metadatos.nombre} (Escenario B)`
          : 'Escenario B';
      }
      state = {
        ...state,
        scenarioB: evaluateScenario(clonedB),
      };
      emit();
    },
    clearScenarioB: () => {
      state = { ...state, scenarioB: null };
      emit();
    },
    loadExampleIntoA: (key) => {
      const network = loadExampleNetwork(key);
      state = {
        ...state,
        activeProblem: null,
        scenarioA: evaluateScenario(network),
        statusMessage: {
          type: 'ok',
          text:
            key === 'abierta'
              ? 'Ejemplo cargado: Servidor transaccional (Red abierta).'
              : 'Ejemplo cargado: Sistema interactivo con CPU y dos discos (Red cerrada).',
        },
      };
      emit();
    },
    loadBulletinProblem: (problemNumber, targetTab, subcaseIdx) => {
      const problem = BULLETIN_PROBLEMS.find((p) => p.numero === problemNumber);
      if (!problem) return;

      const resolvedTab: AppModeTab =
        targetTab ??
        (problem.herramientaPrincipal === 'comparador' ? 'comparar' : problem.herramientaPrincipal);
      const nextState: AppState = {
        ...state,
        activeTab: resolvedTab,
        activeProblem: problem,
        statusMessage: {
          type: 'ok',
          text: `Problema ${problem.numero} cargado: ${problem.titulo}.`,
        },
      };

      if (problem.redAsociada && (resolvedTab === 'simulador' || resolvedTab === 'comparar')) {
        nextState.scenarioA = evaluateScenario(problem.redAsociada);
        if (resolvedTab === 'comparar') {
          const baseB = problem.redComparadaB
            ? cloneNetwork(problem.redComparadaB)
            : cloneNetwork(problem.redAsociada);
          if (!problem.redComparadaB && baseB.metadatos) {
            baseB.metadatos.nombre = `${baseB.metadatos.nombre} (Escenario B)`;
          }
          nextState.scenarioB = evaluateScenario(baseB);
        }
      }

      if (resolvedTab === 'leyes') {
        const chosenInput =
          subcaseIdx !== undefined && problem.subcasosOperacionales?.[subcaseIdx]
            ? problem.subcasosOperacionales[subcaseIdx].input
            : problem.casoOperacional;
        if (chosenInput) {
          const clonedOp = JSON.parse(JSON.stringify(chosenInput)) as OperationalSystemInput;
          const opRes = evaluateOperationalInput(clonedOp);
          nextState.operationalInput = clonedOp;
          nextState.operationalResult = opRes.result;
          nextState.operationalError = opRes.error;
          nextState.operationalEmpty = opRes.isEmpty;
        }
      }

      state = nextState;
      emit();
    },
    resetSimulatorToEmpty: () => {
      state = {
        ...state,
        activeProblem: null,
        scenarioA: evaluateScenario(createEmptyNetwork('abierta')),
        statusMessage: null,
      };
      emit();
    },
    resetOperationalToEmpty: () => {
      const emptyOp = JSON.parse(JSON.stringify(EMPTY_OPERATIONAL_INPUT)) as OperationalSystemInput;
      const opEvalNext = evaluateOperationalInput(emptyOp);
      state = {
        ...state,
        activeProblem: null,
        operationalInput: emptyOp,
        operationalResult: opEvalNext.result,
        operationalError: opEvalNext.error,
        operationalEmpty: opEvalNext.isEmpty,
      };
      emit();
    },
    setStatusMessage: (statusMessage) => {
      state = { ...state, statusMessage };
      emit();
    },
    setOperationalInput: (input) => {
      const evaluated = evaluateOperationalInput(input);
      state = {
        ...state,
        operationalInput: input,
        operationalResult: evaluated.result,
        operationalError: evaluated.error,
        operationalEmpty: evaluated.isEmpty,
      };
      emit();
    },
  };
}
