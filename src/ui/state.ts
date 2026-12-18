import redAbiertaXml from '../../examples/red_abierta.xml?raw';
import redCerradaXml from '../../examples/red_cerrada_interactiva.xml?raw';
import {
  solveClosedNetworkMVA,
  solveOpenNetwork,
  solveOperationalSystem,
} from '../engine/index.ts';
import type {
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

export type SimulationResult = OpenNetworkResult | ClosedNetworkResult;

export interface ScenarioEvaluation {
  network: QueueingNetwork;
  result: SimulationResult | null;
  errors: string[];
}

export interface AppState {
  activeTab: AppModeTab;
  resultsSubTab: ResultsSubTab;
  displayUnit: TimeUnit;
  scenarioA: ScenarioEvaluation;
  scenarioB: ScenarioEvaluation | null;
  statusMessage: { type: 'info' | 'ok' | 'danger'; text: string } | null;
  operationalInput: OperationalSystemInput;
  operationalResult: OperationalLawsResult | null;
  operationalError: string | null;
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
 * Valida y resuelve una red de colas sin lanzar excepciones hacia la UI.
 */
export function evaluateScenario(network: QueueingNetwork): ScenarioEvaluation {
  const cloned = cloneNetwork(network);
  try {
    validateQueueingNetwork(cloned);
    const result =
      cloned.tipo === 'abierta' ? solveOpenNetwork(cloned) : solveClosedNetworkMVA(cloned);
    return { network: cloned, result, errors: [] };
  } catch (err) {
    if (err instanceof NetworkValidationError) {
      return { network: cloned, result: null, errors: err.errors };
    }
    const message = err instanceof Error ? err.message : String(err);
    return { network: cloned, result: null, errors: [message] };
  }
}

/**
 * Evalúa la entrada del módulo independiente de leyes operacionales.
 */
export function evaluateOperationalInput(input: OperationalSystemInput): {
  result: OperationalLawsResult | null;
  error: string | null;
} {
  try {
    const result = solveOperationalSystem(input);
    return { result, error: null };
  } catch (err) {
    return {
      result: null,
      error: err instanceof Error ? err.message : String(err),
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

  if (mode === 'abierta') {
    return {
      version: '1.0',
      tipo: 'abierta',
      ...(metadatos ? { metadatos } : {}),
      parametros: {
        tasaLlegada:
          network.tipo === 'abierta' ? network.parametros.tasaLlegada : 5,
      },
      estaciones,
    };
  }

  const prevNT = network.tipo === 'cerrada' ? network.parametros.numeroTrabajos : 10;
  const prevZ = network.tipo === 'cerrada' ? network.parametros.tiempoReflexion : 4;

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
      tiempoReflexion: prevZ > 0 ? prevZ : 4,
    },
    estaciones,
  };
}

const DEFAULT_OPERATIONAL_INPUT: OperationalSystemInput = {
  T: 300,
  N0: 20,
  asumirEquilibrioFlujo: true,
  toleranciaEquilibrio: 0.05,
  estaciones: [
    {
      id: 'cpu',
      nombre: 'CPU',
      tipoServidor: 'unico',
      Bi: 210,
      Ci: 600,
      V: 6,
    },
  ],
};

export interface AppStore {
  getState: () => AppState;
  subscribe: (listener: (state: AppState) => void) => () => void;
  setActiveTab: (tab: AppModeTab) => void;
  setResultsSubTab: (subTab: ResultsSubTab) => void;
  setDisplayUnit: (unit: TimeUnit) => void;
  setScenarioANetwork: (network: QueueingNetwork) => void;
  setScenarioBNetwork: (network: QueueingNetwork) => void;
  duplicateAToB: () => void;
  clearScenarioB: () => void;
  loadExampleIntoA: (key: ExampleKey) => void;
  setStatusMessage: (msg: AppState['statusMessage']) => void;
  setOperationalInput: (input: OperationalSystemInput) => void;
}

/**
 * Crea el almacén de estado reactivo de la aplicación.
 */
export function createAppStore(initialExample: ExampleKey = 'abierta'): AppStore {
  const initialNetwork = loadExampleNetwork(initialExample);
  const opEval = evaluateOperationalInput(DEFAULT_OPERATIONAL_INPUT);

  let state: AppState = {
    activeTab: 'simulador',
    resultsSubTab: 'resumen',
    displayUnit: 's',
    scenarioA: evaluateScenario(initialNetwork),
    scenarioB: null,
    statusMessage: null,
    operationalInput: DEFAULT_OPERATIONAL_INPUT,
    operationalResult: opEval.result,
    operationalError: opEval.error,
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
    setScenarioANetwork: (network) => {
      state = {
        ...state,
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
        clonedB.metadatos.nombre = `${clonedB.metadatos.nombre} (Escenario B)`;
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
      };
      emit();
    },
  };
}
