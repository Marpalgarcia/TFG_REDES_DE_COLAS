import type {
  OperationalLawsResult,
  OperationalResolutionStep,
  OperationalStationInput,
  OperationalStationResult,
  OperationalSystemInput,
  OperationalVariablesInput,
} from '../models/index.ts';

const CONSISTENCY_REL_TOL = 1e-6;
const ZERO_TOL = 1e-12;

/**
 * Error lanzado cuando los datos operacionales son inválidos o físicamente inconsistentes.
 */
export class OperationalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OperationalError';
  }
}

function assertFiniteNonNegative(value: number | undefined, label: string): void {
  if (value === undefined) return;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new OperationalError(`${label} debe ser un número finito >= 0 (recibido: ${String(value)}).`);
  }
}

function assertFinitePositive(value: number | undefined, label: string): void {
  if (value === undefined) return;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new OperationalError(`${label} debe ser un número finito > 0 (recibido: ${String(value)}).`);
  }
}

function clampTinyNegative(value: number): number {
  return Math.abs(value) <= ZERO_TOL ? 0 : value;
}

function approximatelyEqual(a: number, b: number, relTol = CONSISTENCY_REL_TOL): boolean {
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= relTol * scale;
}

function formatNum(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(6).replace(/\.?0+$/, '');
}

/**
 * Evalúa la hipótesis de equilibrio de flujo calculando el error relativo |A - C| / C.
 */
export function checkFlowBalance(
  arrivals: number,
  completions: number,
  tolerance = 0.05,
): { relativeError: number; balanced: boolean } {
  assertFiniteNonNegative(arrivals, 'Las llegadas (A)');
  assertFiniteNonNegative(completions, 'Las terminaciones (C)');
  assertFiniteNonNegative(tolerance, 'La tolerancia de equilibrio');

  if (completions === 0) {
    if (arrivals === 0) {
      return { relativeError: 0, balanced: true };
    }
    return { relativeError: 1, balanced: false };
  }

  const relativeError = Math.abs(arrivals - completions) / completions;
  return {
    relativeError,
    balanced: relativeError <= tolerance,
  };
}

/**
 * Obtiene las razones de visita V_CPU y V_k del Modelo de Servidor Central a partir
 * de la probabilidad de salida p_0 y las probabilidades de ir a cada dispositivo p_k.
 */
export function computeVisitRatiosFromRouting(
  exitProbabilityP0: number,
  routingProbabilities: Record<string, number>,
): { Vcpu: number; Vdevices: Record<string, number> } {
  if (
    typeof exitProbabilityP0 !== 'number' ||
    !Number.isFinite(exitProbabilityP0) ||
    exitProbabilityP0 <= 0 ||
    exitProbabilityP0 > 1
  ) {
    throw new OperationalError(
      `La probabilidad de salida p_0 debe estar en (0, 1] (recibido: ${String(exitProbabilityP0)}).`,
    );
  }

  let sum = exitProbabilityP0;
  const Vdevices: Record<string, number> = {};

  for (const [deviceId, pk] of Object.entries(routingProbabilities)) {
    assertFiniteNonNegative(pk, `Probabilidad de encaminamiento p_${deviceId}`);
    if (pk > 1) {
      throw new OperationalError(`La probabilidad p_${deviceId} (${pk}) no puede superar 1.`);
    }
    sum += pk;
    Vdevices[deviceId] = pk / exitProbabilityP0;
  }

  if (!approximatelyEqual(sum, 1, 1e-6)) {
    throw new OperationalError(
      `La suma de probabilidades de encaminamiento (p_0 + sum p_k = ${sum}) debe ser igual a 1.`,
    );
  }

  return {
    Vcpu: 1 / exitProbabilityP0,
    Vdevices,
  };
}

/**
 * Aplica la ley del tiempo de respuesta interactivo (R_0 = N_T / X_0 - Z) y la ley
 * de Little para resolver la incógnita faltante entre N_T, X_0 y R_0.
 */
export function solveInteractiveResponseLaw(params: {
  NT?: number;
  X0?: number;
  R0?: number;
  Z: number;
}): { NT: number; X0: number; R0: number; Z: number; N0: number; Nz: number } {
  const { NT, X0, R0, Z } = params;
  assertFiniteNonNegative(Z, 'El tiempo de reflexión (Z)');
  assertFiniteNonNegative(NT, 'El número total de trabajos (N_T)');
  assertFiniteNonNegative(X0, 'La productividad del sistema (X_0)');
  assertFiniteNonNegative(R0, 'El tiempo de respuesta del sistema (R_0)');

  const knownCount = [NT, X0, R0].filter((v) => v !== undefined).length;
  if (knownCount < 2) {
    throw new OperationalError(
      'Se necesitan al menos dos magnitudes conocidas entre N_T, X_0 y R_0 para aplicar la ley interactiva.',
    );
  }

  let resolvedNT = NT;
  let resolvedX0 = X0;
  let resolvedR0 = R0;

  if (resolvedNT !== undefined && resolvedX0 !== undefined && resolvedR0 === undefined) {
    if (resolvedX0 <= 0) {
      throw new OperationalError('No se puede despejar R_0 = N_T / X_0 - Z cuando X_0 = 0.');
    }
    const computedR0 = resolvedNT / resolvedX0 - Z;
    if (computedR0 < -ZERO_TOL) {
      const maxX0 = Z > 0 ? resolvedNT / Z : Number.POSITIVE_INFINITY;
      throw new OperationalError(
        `Resultado físicamente imposible según la ley interactiva: R_0 = ${computedR0.toFixed(4)} < 0. Con N_T = ${resolvedNT} y Z = ${Z}, X_0 no puede superar ${Number.isFinite(maxX0) ? maxX0.toFixed(4) : '∞'}.`,
      );
    }
    resolvedR0 = clampTinyNegative(computedR0);
  } else if (resolvedNT !== undefined && resolvedR0 !== undefined && resolvedX0 === undefined) {
    if (resolvedR0 + Z <= 0) {
      throw new OperationalError(
        'No se puede despejar X_0 = N_T / (R_0 + Z) cuando R_0 + Z = 0.',
      );
    }
    resolvedX0 = resolvedNT / (resolvedR0 + Z);
  } else if (resolvedX0 !== undefined && resolvedR0 !== undefined && resolvedNT === undefined) {
    resolvedNT = resolvedX0 * (resolvedR0 + Z);
  } else if (resolvedNT !== undefined && resolvedX0 !== undefined && resolvedR0 !== undefined) {
    const expectedNT = resolvedX0 * (resolvedR0 + Z);
    if (!approximatelyEqual(resolvedNT, expectedNT)) {
      throw new OperationalError(
        `Los valores N_T (${resolvedNT}), X_0 (${resolvedX0}), R_0 (${resolvedR0}) y Z (${Z}) no satisfacen N_T = X_0 * (R_0 + Z) (esperado N_T = ${expectedNT}).`,
      );
    }
  }

  const finalNT = resolvedNT!;
  const finalX0 = resolvedX0!;
  const finalR0 = resolvedR0!;
  const Nz = finalX0 * Z;
  const N0 = finalX0 * finalR0;

  return { NT: finalNT, X0: finalX0, R0: finalR0, Z, N0, Nz };
}

type SystemScalarKey = 'T' | 'A0' | 'C0' | 'lambda0' | 'tau0' | 'X0' | 'R0' | 'N0' | 'NT' | 'Z' | 'Nz';

type StationScalarKey =
  | 'Ai'
  | 'Ci'
  | 'Bi'
  | 'lambda'
  | 'tau'
  | 'X'
  | 'U'
  | 'S'
  | 'W'
  | 'R'
  | 'Q'
  | 'N'
  | 'V'
  | 'D';

interface InternalStationState extends OperationalStationResult {
  tipoServidor: 'unico' | 'multiservidor' | 'retardo';
}

/**
 * Resuelve de forma bidireccional y encadenada todas las variables operacionales
 * deducibles del sistema y sus estaciones aplicando las leyes operacionales de CESI,
 * registrando cada paso aplicado.
 */
export function solveOperationalSystem(input: OperationalSystemInput): OperationalLawsResult {
  assertFinitePositive(input.T, 'El periodo de observación (T)');
  assertFiniteNonNegative(input.A0, 'Las llegadas al sistema (A_0)');
  assertFiniteNonNegative(input.C0, 'Las terminaciones del sistema (C_0)');
  assertFiniteNonNegative(input.lambda0, 'La tasa de llegada (lambda_0)');
  assertFinitePositive(input.tau0, 'El tiempo entre llegadas (tau_0)');
  assertFiniteNonNegative(input.X0, 'La productividad del sistema (X_0)');
  assertFiniteNonNegative(input.R0, 'El tiempo de respuesta del sistema (R_0)');
  assertFiniteNonNegative(input.N0, 'El número de trabajos en el sistema (N_0)');
  assertFiniteNonNegative(input.NT, 'El número total de trabajos (N_T)');
  assertFiniteNonNegative(input.Z, 'El tiempo de reflexión (Z)');
  assertFiniteNonNegative(input.Nz, 'El número de trabajos en reflexión (N_Z)');

  const tolerance = input.toleranciaEquilibrio ?? 0.05;
  assertFiniteNonNegative(tolerance, 'La tolerancia de equilibrio');

  const rawStations: OperationalStationInput[] = input.estaciones ?? [];
  const seenIds = new Set<string>();
  const stations: InternalStationState[] = rawStations.map((st, idx) => {
    const id = st.id.trim();
    if (!id) {
      throw new OperationalError(`La estación #${idx + 1} debe tener un identificador no vacío.`);
    }
    if (seenIds.has(id)) {
      throw new OperationalError(`Identificador de estación duplicado: "${id}".`);
    }
    seenIds.add(id);

    assertFiniteNonNegative(st.Ai, `A_${id}`);
    assertFiniteNonNegative(st.Ci, `C_${id}`);
    assertFiniteNonNegative(st.Bi, `B_${id}`);
    assertFiniteNonNegative(st.lambda, `lambda_${id}`);
    assertFinitePositive(st.tau, `tau_${id}`);
    assertFiniteNonNegative(st.X, `X_${id}`);
    assertFiniteNonNegative(st.U, `U_${id}`);
    assertFiniteNonNegative(st.S, `S_${id}`);
    assertFiniteNonNegative(st.W, `W_${id}`);
    assertFiniteNonNegative(st.R, `R_${id}`);
    assertFiniteNonNegative(st.Q, `Q_${id}`);
    assertFiniteNonNegative(st.N, `N_${id}`);
    assertFiniteNonNegative(st.V, `V_${id}`);
    assertFiniteNonNegative(st.D, `D_${id}`);

    const stBalance =
      st.Ai !== undefined && st.Ci !== undefined
        ? checkFlowBalance(st.Ai, st.Ci, tolerance)
        : undefined;

    return {
      id,
      nombre: st.nombre,
      tipoServidor: st.tipoServidor ?? 'unico',
      Ai: st.Ai,
      Ci: st.Ci,
      Bi: st.Bi,
      lambda: st.lambda,
      tau: st.tau,
      X: st.X,
      U: st.U,
      S: st.S,
      W: st.W,
      R: st.R,
      Q: st.Q,
      N: st.N,
      V: st.V,
      D: st.D,
      ...(stBalance !== undefined
        ? {
            errorRelativoFlujo: stBalance.relativeError,
            equilibrioFlujo: stBalance.balanced,
          }
        : {}),
    };
  });

  const sysBalance =
    input.A0 !== undefined && input.C0 !== undefined
      ? checkFlowBalance(input.A0, input.C0, tolerance)
      : undefined;

  const sys: Record<SystemScalarKey, number | undefined> = {
    T: input.T,
    A0: input.A0,
    C0: input.C0,
    lambda0: input.lambda0,
    tau0: input.tau0,
    X0: input.X0,
    R0: input.R0,
    N0: input.N0,
    NT: input.NT,
    Z: input.Z,
    Nz: input.Nz,
  };

  const asumirEquilibrio = input.asumirEquilibrioFlujo ?? true;
  const pasos: OperationalResolutionStep[] = [];
  let changed = true;

  const setSys = (
    key: SystemScalarKey,
    rawVal: number,
    ley: string,
    formula: string,
    allowZero = true,
  ): void => {
    if (!Number.isFinite(rawVal)) return;
    if (rawVal < -ZERO_TOL || (!allowZero && rawVal <= ZERO_TOL)) {
      throw new OperationalError(
        `Inconsistencia física al calcular ${key} (${ley}): valor obtenido ${rawVal} (${formula}).`,
      );
    }
    const val = clampTinyNegative(rawVal);
    const prev = sys[key];
    if (prev === undefined) {
      sys[key] = val;
      pasos.push({ ley, variable: key, formula, valor: val });
      changed = true;
    } else if (!approximatelyEqual(prev, val)) {
      throw new OperationalError(
        `Inconsistencia en ${key}: valor conocido ${prev}, pero ${ley} da ${val} (${formula}).`,
      );
    }
  };

  const setSt = (
    st: InternalStationState,
    key: StationScalarKey,
    rawVal: number,
    ley: string,
    formula: string,
    allowZero = true,
  ): void => {
    if (!Number.isFinite(rawVal)) return;
    if (rawVal < -ZERO_TOL || (!allowZero && rawVal <= ZERO_TOL)) {
      throw new OperationalError(
        `Inconsistencia física al calcular ${key}_${st.id} (${ley}): valor obtenido ${rawVal} (${formula}).`,
      );
    }
    const val = clampTinyNegative(rawVal);
    const prev = st[key];
    if (prev === undefined) {
      st[key] = val;
      pasos.push({ ley, variable: `${key}_${st.id}`, formula, valor: val });
      changed = true;
    } else if (!approximatelyEqual(prev, val)) {
      throw new OperationalError(
        `Inconsistencia en ${key}_${st.id}: valor conocido ${prev}, pero ${ley} da ${val} (${formula}).`,
      );
    }
  };

  const solveProductTriplet = (
    product: number | undefined,
    factorA: number | undefined,
    factorB: number | undefined,
    onProduct: (v: number, f: string) => void,
    onFactorA: (v: number, f: string) => void,
    onFactorB: (v: number, f: string) => void,
    labelP: string,
    labelA: string,
    labelB: string,
  ): void => {
    if (factorA !== undefined && factorB !== undefined) {
      onProduct(factorA * factorB, `${labelA} * ${labelB} = ${formatNum(factorA)} * ${formatNum(factorB)}`);
    }
    if (product !== undefined && factorA !== undefined && factorA > ZERO_TOL) {
      onFactorB(product / factorA, `${labelP} / ${labelA} = ${formatNum(product)} / ${formatNum(factorA)}`);
    }
    if (product !== undefined && factorB !== undefined && factorB > ZERO_TOL) {
      onFactorA(product / factorB, `${labelP} / ${labelB} = ${formatNum(product)} / ${formatNum(factorB)}`);
    }
  };

  let iterations = 0;
  while (changed && iterations < 50) {
    changed = false;
    iterations += 1;

    // 1. Definiciones globales en función de T
    solveProductTriplet(
      sys.A0,
      sys.lambda0,
      sys.T,
      (v, f) => setSys('A0', v, 'Definición de tasa de llegada', f),
      (v, f) => setSys('lambda0', v, 'Definición de tasa de llegada', f),
      (v, f) => setSys('T', v, 'Definición de tasa de llegada', f, false),
      'A0',
      'lambda0',
      'T',
    );
    solveProductTriplet(
      sys.C0,
      sys.X0,
      sys.T,
      (v, f) => setSys('C0', v, 'Definición de productividad', f),
      (v, f) => setSys('X0', v, 'Definición de productividad', f),
      (v, f) => setSys('T', v, 'Definición de productividad', f, false),
      'C0',
      'X0',
      'T',
    );
    if (sys.lambda0 !== undefined && sys.lambda0 > ZERO_TOL && sys.tau0 === undefined) {
      setSys('tau0', 1 / sys.lambda0, 'Tiempo medio entre llegadas', `1 / ${formatNum(sys.lambda0)}`, false);
    } else if (sys.tau0 !== undefined && sys.tau0 > ZERO_TOL && sys.lambda0 === undefined) {
      setSys('lambda0', 1 / sys.tau0, 'Tiempo medio entre llegadas', `1 / ${formatNum(sys.tau0)}`);
    }

    // Equilibrio de flujo a nivel de sistema (solo si no hay contradicción de A0 y C0)
    const canBridgeSystemFlow =
      asumirEquilibrio && (sysBalance === undefined || sysBalance.balanced);
    if (canBridgeSystemFlow) {
      if (sys.lambda0 !== undefined && sys.X0 === undefined) {
        setSys('X0', sys.lambda0, 'Equilibrio de flujo', `lambda0 = ${formatNum(sys.lambda0)}`);
      } else if (sys.X0 !== undefined && sys.lambda0 === undefined) {
        setSys('lambda0', sys.X0, 'Equilibrio de flujo', `X0 = ${formatNum(sys.X0)}`);
      }
    }

    // 2. Variables y leyes por estación
    for (const st of stations) {
      const id = st.id;

      // Retardo puro (infinitos servidores): W_i = 0, Q_i = 0, R_i = S_i
      if (st.tipoServidor === 'retardo') {
        setSt(st, 'W', 0, 'Estación de retardo (infinitos servidores)', 'W_i = 0');
        setSt(st, 'Q', 0, 'Estación de retardo (infinitos servidores)', 'Q_i = 0');
        if (st.S !== undefined && st.R === undefined) {
          setSt(st, 'R', st.S, 'Estación de retardo (infinitos servidores)', `S_${id} = ${formatNum(st.S)}`);
        } else if (st.R !== undefined && st.S === undefined) {
          setSt(st, 'S', st.R, 'Estación de retardo (infinitos servidores)', `R_${id} = ${formatNum(st.R)}`);
        }
      }

      // Definiciones básicas con T, A_i, C_i, B_i
      solveProductTriplet(
        st.Ai,
        st.lambda,
        sys.T,
        (v, f) => setSt(st, 'Ai', v, 'Definición de tasa de llegada', f),
        (v, f) => setSt(st, 'lambda', v, 'Definición de tasa de llegada', f),
        (v, f) => setSys('T', v, 'Definición de tasa de llegada', f, false),
        `A_${id}`,
        `lambda_${id}`,
        'T',
      );
      if (st.lambda !== undefined && st.lambda > ZERO_TOL && st.tau === undefined) {
        setSt(st, 'tau', 1 / st.lambda, 'Tiempo medio entre llegadas', `1 / ${formatNum(st.lambda)}`, false);
      } else if (st.tau !== undefined && st.tau > ZERO_TOL && st.lambda === undefined) {
        setSt(st, 'lambda', 1 / st.tau, 'Tiempo medio entre llegadas', `1 / ${formatNum(st.tau)}`);
      }

      solveProductTriplet(
        st.Ci,
        st.X,
        sys.T,
        (v, f) => setSt(st, 'Ci', v, 'Definición de productividad', f),
        (v, f) => setSt(st, 'X', v, 'Definición de productividad', f),
        (v, f) => setSys('T', v, 'Definición de productividad', f, false),
        `C_${id}`,
        `X_${id}`,
        'T',
      );
      solveProductTriplet(
        st.Bi,
        st.U,
        sys.T,
        (v, f) => setSt(st, 'Bi', v, 'Definición de utilización', f),
        (v, f) => setSt(st, 'U', v, 'Definición de utilización', f),
        (v, f) => setSys('T', v, 'Definición de utilización', f, false),
        `B_${id}`,
        `U_${id}`,
        'T',
      );
      solveProductTriplet(
        st.Bi,
        st.S,
        st.Ci,
        (v, f) => setSt(st, 'Bi', v, 'Definición de tiempo de servicio', f),
        (v, f) => setSt(st, 'S', v, 'Definición de tiempo de servicio', f),
        (v, f) => setSt(st, 'Ci', v, 'Definición de tiempo de servicio', f),
        `B_${id}`,
        `S_${id}`,
        `C_${id}`,
      );
      solveProductTriplet(
        st.Ci,
        st.V,
        sys.C0,
        (v, f) => setSt(st, 'Ci', v, 'Definición de razón de visita', f),
        (v, f) => setSt(st, 'V', v, 'Definición de razón de visita', f),
        (v, f) => setSys('C0', v, 'Definición de razón de visita', f),
        `C_${id}`,
        `V_${id}`,
        'C0',
      );
      solveProductTriplet(
        st.Bi,
        st.D,
        sys.C0,
        (v, f) => setSt(st, 'Bi', v, 'Definición de demanda de servicio', f),
        (v, f) => setSt(st, 'D', v, 'Definición de demanda de servicio', f),
        (v, f) => setSys('C0', v, 'Definición de demanda de servicio', f),
        `B_${id}`,
        `D_${id}`,
        'C0',
      );

      // Equilibrio de flujo por estación
      const stBalance =
        st.Ai !== undefined && st.Ci !== undefined
          ? checkFlowBalance(st.Ai, st.Ci, tolerance)
          : undefined;
      const canBridgeStFlow = asumirEquilibrio && (stBalance === undefined || stBalance.balanced);
      if (canBridgeStFlow) {
        if (st.lambda !== undefined && st.X === undefined) {
          setSt(st, 'X', st.lambda, 'Equilibrio de flujo', `lambda_${id} = ${formatNum(st.lambda)}`);
        } else if (st.X !== undefined && st.lambda === undefined) {
          setSt(st, 'lambda', st.X, 'Equilibrio de flujo', `X_${id} = ${formatNum(st.X)}`);
        }
      }

      // Demanda de servicio: D_i = V_i * S_i
      solveProductTriplet(
        st.D,
        st.V,
        st.S,
        (v, f) => setSt(st, 'D', v, 'Definición de demanda de servicio', f),
        (v, f) => setSt(st, 'V', v, 'Definición de demanda de servicio', f),
        (v, f) => setSt(st, 'S', v, 'Definición de demanda de servicio', f),
        `D_${id}`,
        `V_${id}`,
        `S_${id}`,
      );

      // Ley de la utilización: U_i = X_i * S_i
      const rateForSt = st.X ?? (canBridgeStFlow ? st.lambda : undefined);
      const rateStLabel = st.X !== undefined ? `X_${id}` : `lambda_${id}`;
      solveProductTriplet(
        st.U,
        rateForSt,
        st.S,
        (v, f) => setSt(st, 'U', v, 'Ley de la utilización', f),
        (v, f) => setSt(st, 'X', v, 'Ley de la utilización', f),
        (v, f) => setSt(st, 'S', v, 'Ley de la utilización', f),
        `U_${id}`,
        rateStLabel,
        `S_${id}`,
      );

      // Ley del flujo forzado: X_i = V_i * X_0  y  U_i = X_0 * D_i
      solveProductTriplet(
        st.X,
        st.V,
        sys.X0,
        (v, f) => setSt(st, 'X', v, 'Ley del flujo forzado', f),
        (v, f) => setSt(st, 'V', v, 'Ley del flujo forzado', f),
        (v, f) => setSys('X0', v, 'Ley del flujo forzado', f),
        `X_${id}`,
        `V_${id}`,
        'X0',
      );
      solveProductTriplet(
        st.U,
        sys.X0,
        st.D,
        (v, f) => setSt(st, 'U', v, 'Ley del flujo forzado (utilización-demanda)', f),
        (v, f) => setSys('X0', v, 'Ley del flujo forzado (utilización-demanda)', f),
        (v, f) => setSt(st, 'D', v, 'Ley del flujo forzado (utilización-demanda)', f),
        `U_${id}`,
        'X0',
        `D_${id}`,
      );

      // Identidades de estación: R_i = W_i + S_i y N_i = Q_i + U_i
      if (st.W !== undefined && st.S !== undefined) {
        setSt(
          st,
          'R',
          st.W + st.S,
          'Descomposición del tiempo de respuesta',
          `W_${id} + S_${id} = ${formatNum(st.W)} + ${formatNum(st.S)}`,
        );
      } else if (st.R !== undefined && st.S !== undefined) {
        setSt(
          st,
          'W',
          st.R - st.S,
          'Descomposición del tiempo de respuesta',
          `R_${id} - S_${id} = ${formatNum(st.R)} - ${formatNum(st.S)}`,
        );
      } else if (st.R !== undefined && st.W !== undefined) {
        setSt(
          st,
          'S',
          st.R - st.W,
          'Descomposición del tiempo de respuesta',
          `R_${id} - W_${id} = ${formatNum(st.R)} - ${formatNum(st.W)}`,
        );
      }

      if (st.tipoServidor !== 'multiservidor') {
        if (st.Q !== undefined && st.U !== undefined) {
          setSt(
            st,
            'N',
            st.Q + st.U,
            'Descomposición de trabajos en estación',
            `Q_${id} + U_${id} = ${formatNum(st.Q)} + ${formatNum(st.U)}`,
          );
        } else if (st.N !== undefined && st.U !== undefined) {
          setSt(
            st,
            'Q',
            st.N - st.U,
            'Descomposición de trabajos en estación',
            `N_${id} - U_${id} = ${formatNum(st.N)} - ${formatNum(st.U)}`,
          );
        } else if (st.N !== undefined && st.Q !== undefined) {
          setSt(
            st,
            'U',
            st.N - st.Q,
            'Descomposición de trabajos en estación',
            `N_${id} - Q_${id} = ${formatNum(st.N)} - ${formatNum(st.Q)}`,
          );
        }
      }

      // Ley de Little en la estación: N_i = X_i * R_i
      const effectiveRateSt = st.X ?? (canBridgeStFlow ? st.lambda : undefined);
      const effectiveRateStName = st.X !== undefined ? `X_${id}` : `lambda_${id}`;
      solveProductTriplet(
        st.N,
        effectiveRateSt,
        st.R,
        (v, f) => setSt(st, 'N', v, 'Ley de Little (estación)', f),
        (v, f) => setSt(st, 'X', v, 'Ley de Little (estación)', f),
        (v, f) => setSt(st, 'R', v, 'Ley de Little (estación)', f),
        `N_${id}`,
        effectiveRateStName,
        `R_${id}`,
      );

      // Ley de Little en la cola: Q_i = X_i * W_i
      solveProductTriplet(
        st.Q,
        effectiveRateSt,
        st.W,
        (v, f) => setSt(st, 'Q', v, 'Ley de Little (cola)', f),
        (v, f) => setSt(st, 'X', v, 'Ley de Little (cola)', f),
        (v, f) => setSt(st, 'W', v, 'Ley de Little (cola)', f),
        `Q_${id}`,
        effectiveRateStName,
        `W_${id}`,
      );
    }

    // 3. Ley general del tiempo de respuesta: R_0 = sum(V_i * R_i)
    if (stations.length > 0) {
      const missingR = stations.filter((s) => s.V === undefined || s.R === undefined);
      if (missingR.length === 0) {
        const sumR0 = stations.reduce((acc, s) => acc + s.V! * s.R!, 0);
        const terms = stations.map((s) => `${formatNum(s.V!)}*${formatNum(s.R!)}`).join(' + ');
        setSys('R0', sumR0, 'Ley general del tiempo de respuesta', terms);
      } else if (missingR.length === 1 && sys.R0 !== undefined) {
        const target = missingR[0];
        const partialSum = stations
          .filter((s) => s !== target)
          .reduce((acc, s) => acc + s.V! * s.R!, 0);
        const residual = sys.R0 - partialSum;
        if (target.V !== undefined && target.V > ZERO_TOL && target.R === undefined) {
          setSt(
            target,
            'R',
            residual / target.V,
            'Ley general del tiempo de respuesta',
            `(R0 - sum_otros) / V_${target.id} = (${formatNum(sys.R0)} - ${formatNum(partialSum)}) / ${formatNum(target.V)}`,
          );
        } else if (target.R !== undefined && target.R > ZERO_TOL && target.V === undefined) {
          setSt(
            target,
            'V',
            residual / target.R,
            'Ley general del tiempo de respuesta',
            `(R0 - sum_otros) / R_${target.id} = (${formatNum(sys.R0)} - ${formatNum(partialSum)}) / ${formatNum(target.R)}`,
          );
        }
      }

      // Conservación de trabajos en el sistema: N_0 = sum(N_i)
      const missingN = stations.filter((s) => s.N === undefined);
      if (missingN.length === 0) {
        const sumN0 = stations.reduce((acc, s) => acc + s.N!, 0);
        setSys(
          'N0',
          sumN0,
          'Suma de trabajos en estaciones',
          stations.map((s) => formatNum(s.N!)).join(' + '),
        );
      } else if (missingN.length === 1 && sys.N0 !== undefined) {
        const target = missingN[0];
        const partialN = stations
          .filter((s) => s !== target)
          .reduce((acc, s) => acc + s.N!, 0);
        setSt(
          target,
          'N',
          sys.N0 - partialN,
          'Suma de trabajos en estaciones',
          `N0 - sum_otros = ${formatNum(sys.N0)} - ${formatNum(partialN)}`,
        );
      }
    }

    // 4. Ley de Little en el sistema: N_0 = X_0 * R_0
    const effectiveSysRate = sys.X0 ?? (canBridgeSystemFlow ? sys.lambda0 : undefined);
    const effectiveSysRateName = sys.X0 !== undefined ? 'X0' : 'lambda0';
    solveProductTriplet(
      sys.N0,
      effectiveSysRate,
      sys.R0,
      (v, f) => setSys('N0', v, 'Ley de Little (sistema)', f),
      (v, f) => setSys('X0', v, 'Ley de Little (sistema)', f),
      (v, f) => setSys('R0', v, 'Ley de Little (sistema)', f),
      'N0',
      effectiveSysRateName,
      'R0',
    );

    // 5. Ley interactiva y conservación en redes cerradas: N_T = N_0 + N_Z, N_Z = X_0 * Z
    if (sys.N0 !== undefined && sys.Nz !== undefined) {
      setSys(
        'NT',
        sys.N0 + sys.Nz,
        'Conservación de trabajos en red cerrada',
        `N0 + Nz = ${formatNum(sys.N0)} + ${formatNum(sys.Nz)}`,
      );
    } else if (sys.NT !== undefined && sys.Nz !== undefined) {
      setSys(
        'N0',
        sys.NT - sys.Nz,
        'Conservación de trabajos en red cerrada',
        `NT - Nz = ${formatNum(sys.NT)} - ${formatNum(sys.Nz)}`,
      );
    } else if (sys.NT !== undefined && sys.N0 !== undefined) {
      setSys(
        'Nz',
        sys.NT - sys.N0,
        'Conservación de trabajos en red cerrada',
        `NT - N0 = ${formatNum(sys.NT)} - ${formatNum(sys.N0)}`,
      );
    }

    solveProductTriplet(
      sys.Nz,
      effectiveSysRate,
      sys.Z,
      (v, f) => setSys('Nz', v, 'Ley de Little (terminales)', f),
      (v, f) => setSys('X0', v, 'Ley de Little (terminales)', f),
      (v, f) => setSys('Z', v, 'Ley de Little (terminales)', f),
      'Nz',
      effectiveSysRateName,
      'Z',
    );

    // Ley del tiempo de respuesta interactivo: N_T = X_0 * (R_0 + Z)
    if (sys.Z !== undefined) {
      if (sys.NT !== undefined && effectiveSysRate !== undefined && effectiveSysRate > ZERO_TOL && sys.R0 === undefined) {
        setSys(
          'R0',
          sys.NT / effectiveSysRate - sys.Z,
          'Ley del tiempo de respuesta interactivo',
          `NT / ${effectiveSysRateName} - Z = ${formatNum(sys.NT)} / ${formatNum(effectiveSysRate)} - ${formatNum(sys.Z)}`,
        );
      } else if (
        sys.NT !== undefined &&
        sys.R0 !== undefined &&
        sys.R0 + sys.Z > ZERO_TOL &&
        sys.X0 === undefined
      ) {
        setSys(
          'X0',
          sys.NT / (sys.R0 + sys.Z),
          'Ley del tiempo de respuesta interactivo',
          `NT / (R0 + Z) = ${formatNum(sys.NT)} / (${formatNum(sys.R0)} + ${formatNum(sys.Z)})`,
        );
      } else if (effectiveSysRate !== undefined && sys.R0 !== undefined && sys.NT === undefined) {
        setSys(
          'NT',
          effectiveSysRate * (sys.R0 + sys.Z),
          'Ley del tiempo de respuesta interactivo',
          `${effectiveSysRateName} * (R0 + Z) = ${formatNum(effectiveSysRate)} * (${formatNum(sys.R0)} + ${formatNum(sys.Z)})`,
        );
      }
    } else if (
      sys.NT !== undefined &&
      effectiveSysRate !== undefined &&
      effectiveSysRate > ZERO_TOL &&
      sys.R0 !== undefined
    ) {
      setSys(
        'Z',
        sys.NT / effectiveSysRate - sys.R0,
        'Ley del tiempo de respuesta interactivo',
        `NT / ${effectiveSysRateName} - R0 = ${formatNum(sys.NT)} / ${formatNum(effectiveSysRate)} - ${formatNum(sys.R0)}`,
      );
    }
  }

  const finalStations: OperationalStationResult[] = stations.map((st) => {
    const { tipoServidor: _omit, ...rest } = st;
    void _omit;
    return rest;
  });

  return {
    ...(sys.T !== undefined ? { T: sys.T } : {}),
    ...(sys.A0 !== undefined ? { A0: sys.A0 } : {}),
    ...(sys.C0 !== undefined ? { C0: sys.C0 } : {}),
    ...(sys.lambda0 !== undefined ? { lambda0: sys.lambda0 } : {}),
    ...(sys.tau0 !== undefined ? { tau0: sys.tau0 } : {}),
    ...(sys.X0 !== undefined ? { X0: sys.X0 } : {}),
    ...(sys.R0 !== undefined ? { R0: sys.R0 } : {}),
    ...(sys.N0 !== undefined ? { N0: sys.N0 } : {}),
    ...(sys.NT !== undefined ? { NT: sys.NT } : {}),
    ...(sys.Z !== undefined ? { Z: sys.Z } : {}),
    ...(sys.Nz !== undefined ? { Nz: sys.Nz } : {}),
    ...(sysBalance !== undefined
      ? {
          errorRelativoFlujoSistema: sysBalance.relativeError,
          equilibrioFlujoSistema: sysBalance.balanced,
        }
      : {}),
    estaciones: finalStations,
    pasos,
  };
}

/**
 * Calcula variables operacionales deducidas (lambda_i, tau_i, X_i, U_i, S_i, V_i, D_i, ...)
 * a partir de medidas básicas de monitorización (T, A_i, C_i, B_i, A_0, C_0).
 */
export function analyzeOperationalVariables(
  input: OperationalVariablesInput,
): OperationalLawsResult {
  if (typeof input.T !== 'number' || !Number.isFinite(input.T) || input.T <= 0) {
    throw new OperationalError(
      `El periodo de observación T debe ser un número finito > 0 (recibido: ${String(input.T)}).`,
    );
  }
  return solveOperationalSystem({
    T: input.T,
    A0: input.A0,
    C0: input.C0,
    toleranciaEquilibrio: input.toleranciaEquilibrio,
    asumirEquilibrioFlujo: true,
    estaciones: input.estaciones,
  });
}
