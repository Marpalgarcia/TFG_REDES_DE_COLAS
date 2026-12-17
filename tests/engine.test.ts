import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClosedQueueingNetwork, OpenQueueingNetwork } from '../src/models/index.ts';
import { NetworkValidationError, fromXML } from '../src/persistence/index.ts';
import {
  OperationalError,
  analyzeOperationalVariables,
  checkFlowBalance,
  computeAsymptoticBounds,
  computeVisitRatiosFromRouting,
  generateClosedAsymptoticSeries,
  generateOpenAsymptoticSeries,
  solveClosedNetworkMVA,
  solveInteractiveResponseLaw,
  solveOpenNetwork,
  solveOperationalSystem,
} from '../src/engine/index.ts';

function readExample(filename: string): string {
  return readFileSync(resolve(process.cwd(), 'examples', filename), 'utf-8');
}

describe('Motor de cálculo CESI', () => {
  describe('Leyes y variables operacionales (operationalLaws.ts)', () => {
    it('resuelve el Problema 1 del boletín aplicando Little y utilización de forma bidireccional', () => {
      // (a) X = 240 pet/s, R = 20 ms -> N = 4.8
      const partA = solveOperationalSystem({ X0: 240, R0: 0.02 });
      expect(partA.N0).toBeCloseTo(4.8, 6);
      expect(partA.pasos.some((p) => p.ley.includes('Little'))).toBe(true);

      // (b) N = 6 trabajos, X = 90 trab/min = 1.5 trab/s -> R = 4 s
      const partB = solveOperationalSystem({ N0: 6, X0: 1.5 });
      expect(partB.R0).toBeCloseTo(4, 6);

      // (c) X = 40 op/s, S = 12.5 ms, Q = 0.5 -> W = 12.5 ms, U = 0.5, N = 1, R = 25 ms
      const partC = solveOperationalSystem({
        estaciones: [
          {
            id: 'disco',
            nombre: 'Disco',
            X: 40,
            S: 0.0125,
            Q: 0.5,
          },
        ],
      });
      const disco = partC.estaciones[0];
      expect(disco.W).toBeCloseTo(0.0125, 6);
      expect(disco.U).toBeCloseTo(0.5, 6);
      expect(disco.N).toBeCloseTo(1, 6);
      expect(disco.R).toBeCloseTo(0.025, 6);
    });

    it('resuelve el Problema 2 y el Problema 15 a partir de medidas crudas (T, A, C, B) y equilibrio de flujo', () => {
      // Problema 2: T = 3600 s, A = 1450, C = 1440, B = 2880 s, R = 10 s
      const prob2 = solveOperationalSystem({
        T: 3600,
        R0: 10,
        A0: 1450,
        C0: 1440,
        estaciones: [{ id: 'cpu', nombre: 'CPU', Ai: 1450, Ci: 1440, Bi: 2880 }],
      });
      expect(prob2.equilibrioFlujoSistema).toBe(true);
      expect(prob2.errorRelativoFlujoSistema).toBeCloseTo(10 / 1440, 6);
      expect(prob2.estaciones[0].lambda).toBeCloseTo(1450 / 3600, 6);
      expect(prob2.estaciones[0].X).toBeCloseTo(0.4, 6);
      expect(prob2.estaciones[0].U).toBeCloseTo(0.8, 6);
      expect(prob2.estaciones[0].S).toBeCloseTo(2, 6);
      expect(prob2.N0).toBeCloseTo(4, 6);

      // Problema 15: T = 120 s, B = 84 s, A = 1530, C = 1500, V = 6
      const prob15 = solveOperationalSystem({
        T: 120,
        estaciones: [{ id: 'cpu', nombre: 'CPU', Ai: 1530, Ci: 1500, Bi: 84, V: 6 }],
      });
      const cpu15 = prob15.estaciones[0];
      expect(cpu15.lambda).toBeCloseTo(12.75, 6);
      expect(cpu15.X).toBeCloseTo(12.5, 6);
      expect(cpu15.U).toBeCloseTo(0.7, 6);
      expect(cpu15.S).toBeCloseTo(0.056, 6);
      expect(cpu15.D).toBeCloseTo(0.336, 6);
      expect(cpu15.errorRelativoFlujo).toBeCloseTo(0.02, 6);
      expect(cpu15.equilibrioFlujo).toBe(true);
      expect(prob15.X0).toBeCloseTo(12.5 / 6, 6);
    });

    it('resuelve de forma encadenada el Problema 3 (flujo forzado + Little)', () => {
      const prob3 = solveOperationalSystem({
        T: 300,
        N0: 20,
        estaciones: [{ id: 'cpu', nombre: 'CPU', Bi: 210, Ci: 600, V: 6 }],
      });
      expect(prob3.estaciones[0].X).toBeCloseTo(2, 6);
      expect(prob3.estaciones[0].U).toBeCloseTo(0.7, 6);
      expect(prob3.estaciones[0].S).toBeCloseTo(0.35, 6);
      expect(prob3.estaciones[0].D).toBeCloseTo(2.1, 6);
      expect(prob3.X0).toBeCloseTo(1 / 3, 6);
      expect(prob3.R0).toBeCloseTo(60, 6);
    });

    it('resuelve la ley interactiva (Problema 4) y rechaza productividades imposibles (R_0 < 0)', () => {
      const partA = solveInteractiveResponseLaw({ NT: 800, Z: 12, X0: 50 });
      expect(partA.R0).toBeCloseTo(4, 6);
      expect(partA.Nz).toBeCloseTo(600, 6);
      expect(partA.N0).toBeCloseTo(200, 6);

      // (c) Con X0 = 70 > NT/Z = 66.67 resulta R0 < 0 -> imposible
      expect(() => solveInteractiveResponseLaw({ NT: 800, Z: 12, X0: 70 })).toThrow(
        OperationalError,
      );

      // (d) Despeje de NT
      const partD = solveInteractiveResponseLaw({ X0: 50, R0: 2, Z: 12 });
      expect(partD.NT).toBeCloseTo(700, 6);
    });

    it('calcula variables básicas con analyzeOperationalVariables y checkFlowBalance', () => {
      const balanced = checkFlowBalance(1530, 1500, 0.05);
      expect(balanced.relativeError).toBeCloseTo(0.02, 6);
      expect(balanced.balanced).toBe(true);

      const unbalanced = checkFlowBalance(120, 100, 0.05);
      expect(unbalanced.relativeError).toBeCloseTo(0.2, 6);
      expect(unbalanced.balanced).toBe(false);

      const zeroCompletions = checkFlowBalance(5, 0);
      expect(zeroCompletions.balanced).toBe(false);
      expect(Number.isFinite(zeroCompletions.relativeError)).toBe(true);

      const vars = analyzeOperationalVariables({
        T: 1800,
        C0: 5400,
        estaciones: [
          { id: 'cpu', nombre: 'CPU', Bi: 972, Ci: 81000 },
          { id: 'd1', nombre: 'Disco 1', Bi: 702, Ci: 43200 },
          { id: 'd2', nombre: 'Disco 2', Bi: 486, Ci: 32400 },
        ],
      });
      // Problema 32(a)
      expect(vars.X0).toBeCloseTo(3, 6);
      expect(vars.estaciones[0].V).toBeCloseTo(15, 6);
      expect(vars.estaciones[0].S).toBeCloseTo(0.012, 6);
      expect(vars.estaciones[0].D).toBeCloseTo(0.18, 6);
      expect(vars.estaciones[0].U).toBeCloseTo(0.54, 6);
      expect(vars.estaciones[1].V).toBeCloseTo(8, 6);
      expect(vars.estaciones[1].S).toBeCloseTo(0.01625, 6);
      expect(vars.estaciones[1].D).toBeCloseTo(0.13, 6);
      expect(vars.estaciones[1].U).toBeCloseTo(0.39, 6);
      expect(vars.estaciones[2].V).toBeCloseTo(6, 6);
      expect(vars.estaciones[2].S).toBeCloseTo(0.015, 6);
      expect(vars.estaciones[2].D).toBeCloseTo(0.09, 6);
      expect(vars.estaciones[2].U).toBeCloseTo(0.27, 6);
    });

    it('calcula razones de visita desde probabilidades de encaminamiento (Problema 28)', () => {
      const { Vcpu, Vdevices } = computeVisitRatiosFromRouting(0.1, { d1: 0.6, d2: 0.3 });
      expect(Vcpu).toBeCloseTo(10, 6);
      expect(Vdevices.d1).toBeCloseTo(6, 6);
      expect(Vdevices.d2).toBeCloseTo(3, 6);
    });
  });

  describe('Redes abiertas (openNetwork.ts)', () => {
    it('coincide con solvenet.c en el ejemplo de las diapositivas (lambda0 = 5)', () => {
      const network: OpenQueueingNetwork = {
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 5 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 9, tiempoServicio: 0.01 },
          { id: 'disco', nombre: 'DISCO', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 3, tiempoServicio: 0.02 },
          { id: 'red', nombre: 'RED', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 5, tiempoServicio: 0.016 },
        ],
      };

      const res = solveOpenNetwork(network);
      expect(res.estable).toBe(true);
      expect(res.X0).toBeCloseTo(5, 6);
      expect(res.R0).toBeCloseTo(0.38268398, 4);
      expect(res.N0).toBeCloseTo(1.91341991, 4);
      expect(res.demandaTotalD).toBeCloseTo(0.23, 6);
      expect(res.lambdaMax).toBeCloseTo(11.111111, 4);

      expect(res.estaciones[0].Ui).toBeCloseTo(0.45, 4);
      expect(res.estaciones[0].Ni).toBeCloseTo(0.8182, 4);
      expect(res.estaciones[0].Ri).toBeCloseTo(0.0182, 4);
      expect(res.estaciones[0].Xi).toBeCloseTo(45, 4);
      expect(res.estaciones[0].Qi).toBeCloseTo(0.3682, 4);
      expect(res.estaciones[0].esCuelloBotella).toBe(true);

      expect(res.estaciones[1].Ui).toBeCloseTo(0.3, 4);
      expect(res.estaciones[2].Ui).toBeCloseTo(0.4, 4);
    });

    it('resuelve correctamente examples/red_abierta.xml (Problema 5 del boletín)', () => {
      const network = fromXML(readExample('red_abierta.xml'));
      if (network.tipo !== 'abierta') throw new Error('Se esperaba red abierta');

      const res = solveOpenNetwork(network);
      expect(res.estable).toBe(true);
      expect(res.estaciones[0].Di).toBeCloseTo(0.108, 6);
      expect(res.estaciones[1].Di).toBeCloseTo(0.125, 6);
      expect(res.estaciones[2].Di).toBeCloseTo(0.09, 6);
      expect(res.estaciones[0].Ui).toBeCloseTo(0.54, 6);
      expect(res.estaciones[1].Ui).toBeCloseTo(0.625, 6);
      expect(res.estaciones[2].Ui).toBeCloseTo(0.45, 6);
      expect(res.estaciones[0].Ri).toBeCloseTo(0.012 / 0.46, 5);
      expect(res.estaciones[1].Ri).toBeCloseTo(0.025 / 0.375, 5);
      expect(res.estaciones[2].Ri).toBeCloseTo(0.03 / 0.55, 5);
      const expectedR0 = 0.108 / 0.46 + 0.125 / 0.375 + 0.09 / 0.55;
      expect(res.R0).toBeCloseTo(expectedR0, 6);
      expect(res.R0).toBeCloseTo(0.732, 3);
      expect(res.N0).toBeCloseTo(5 * expectedR0, 6);
      expect(res.lambdaMax).toBeCloseTo(8, 6);
      expect(res.limites.cuellosBotellaIds).toEqual(['disco1']);
    });

    it('resuelve los Problemas 9 y 28 del boletín', () => {
      // Problema 9(a)
      const prob9a = solveOpenNetwork({
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 2 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 15, tiempoServicio: 0.01 },
          { id: 'd1', nombre: 'Disco 1', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 10, tiempoServicio: 0.03 },
          { id: 'd2', nombre: 'Disco 2', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 4, tiempoServicio: 0.09 },
        ],
      });
      expect(prob9a.R0).toBeCloseTo(2.25, 3);
      expect(prob9a.lambdaMax).toBeCloseTo(1 / 0.36, 5);

      // Problema 28(c): lambda0 = 6
      const prob28 = solveOpenNetwork({
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 6 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 10, tiempoServicio: 0.004 },
          { id: 'd1', nombre: 'Disco 1', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 6, tiempoServicio: 0.02 },
          { id: 'd2', nombre: 'Disco 2', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 3, tiempoServicio: 0.03 },
        ],
      });
      expect(prob28.R0).toBeCloseTo(0.6771, 3);
      expect(prob28.lambdaMax).toBeCloseTo(1 / 0.12, 5);
    });

    it('detecta saturación explícita (U_i = 1 y U_i > 1) sin NaN ni Infinity silenciosos', () => {
      // U_1 = 1.0 exacto (disco 1 en Problema 5 con lambda0 = 8)
      const exactSat = solveOpenNetwork({
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 8 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 9, tiempoServicio: 0.012 },
          { id: 'disco1', nombre: 'Disco 1', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 5, tiempoServicio: 0.025 },
        ],
      });
      expect(exactSat.estable).toBe(false);
      expect(exactSat.estacionesSaturadas).toEqual(['disco1']);
      expect(exactSat.R0).toBeNull();
      expect(exactSat.N0).toBeNull();
      expect(exactSat.lambdaMax).toBeCloseTo(8, 6);
      expect(exactSat.X0).toBeCloseTo(8, 6);
      expect(exactSat.estaciones[1].saturada).toBe(true);
      expect(exactSat.estaciones[1].Ri).toBeNull();
      expect(exactSat.estaciones[1].Ni).toBeNull();
      expect(exactSat.diagnostico).toContain('saturada');

      // Problema 19(b): lambda0 = 40, V = 3 * 2.5 = 7.5, S = 0.004 -> U = 1.2 > 1
      const overSat = solveOpenNetwork({
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 40 },
        estaciones: [
          { id: 'disco', nombre: 'Disco BD', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 7.5, tiempoServicio: 0.004 },
        ],
      });
      expect(overSat.estable).toBe(false);
      expect(overSat.estaciones[0].Ui).toBeCloseTo(1.2, 6);
      expect(overSat.lambdaMax).toBeCloseTo(100 / 3, 5);
      expect(overSat.R0).toBeNull();
      expect(overSat.N0).toBeNull();
    });
  });

  describe('Límites asintóticos y series (asymptoticBounds.ts)', () => {
    it('resuelve el Problema 6 del boletín (cotas optimistas, pesimistas, N_T^* y equilibrado)', () => {
      const prob6: ClosedQueueingNetwork = {
        version: '1.0',
        tipo: 'cerrada',
        parametros: { subtipo: 'interactiva', numeroTrabajos: 40, tiempoReflexion: 10 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 14, tiempoServicio: 0.01 },
          { id: 'd1', nombre: 'Disco 1', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 4, tiempoServicio: 0.06 },
          { id: 'd2', nombre: 'Disco 2', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 8, tiempoServicio: 0.07 },
        ],
      };

      const bounds = computeAsymptoticBounds(prob6);
      expect(bounds.demandaTotalD).toBeCloseTo(0.94, 6);
      expect(bounds.demandaCuelloBotellaDb).toBeCloseTo(0.56, 6);
      expect(bounds.cuellosBotellaIds).toEqual(['d2']);
      expect(bounds.productividadMaximaXmax).toBeCloseTo(1 / 0.56, 5);
      expect(bounds.puntoSaturacionNtStar).toBeCloseTo(10.94 / 0.56, 4);
      expect(bounds.puntoSaturacionEntero).toBe(20);
      expect(bounds.cotaProductividadX0).toBeCloseTo(1 / 0.56, 5);
      expect(bounds.tiempoRespuestaMinimoRmin).toBeCloseTo(12.4, 5);
      expect(bounds.cotaPesimistaTiempoRespuestaR0).toBeCloseTo(40 * 0.94, 5);
      expect(bounds.referenciaEquilibrada?.estaEquilibrado).toBe(false);
    });

    it('detecta múltiples cuellos de botella en un sistema equilibrado y genera series válidas', () => {
      const balancedNet: ClosedQueueingNetwork = {
        version: '1.0',
        tipo: 'cerrada',
        parametros: { subtipo: 'batch', numeroTrabajos: 5, tiempoReflexion: 0 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 10, tiempoServicio: 0.02 },
          { id: 'd1', nombre: 'Disco 1', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 4, tiempoServicio: 0.05 },
          { id: 'd2', nombre: 'Disco 2', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 2, tiempoServicio: 0.1 },
        ],
      };

      const bounds = computeAsymptoticBounds(balancedNet);
      expect(bounds.cuellosBotellaIds).toEqual(['cpu', 'd1', 'd2']);
      expect(bounds.referenciaEquilibrada?.estaEquilibrado).toBe(true);
      expect(bounds.referenciaEquilibrada?.factorDesequilibrio).toBeCloseTo(1, 6);

      const mva = solveClosedNetworkMVA(balancedNet);
      expect(mva.estaciones.every((e) => e.esCuelloBotella)).toBe(true);
      expect(mva.X0).toBeCloseTo(bounds.referenciaEquilibrada!.productividadEquilibradaX0!, 6);
      expect(mva.R0).toBeCloseTo(bounds.referenciaEquilibrada!.tiempoRespuestaEquilibradoR0!, 6);

      const closedSeries = generateClosedAsymptoticSeries(balancedNet, { maxJobs: 8 });
      expect(closedSeries).toHaveLength(8);
      for (const pt of closedSeries) {
        expect(pt.X0Pesimista).toBeLessThanOrEqual(pt.X0Optimista + 1e-12);
        expect(pt.R0Optimista).toBeLessThanOrEqual(pt.R0Pesimista + 1e-12);
      }

      const openNet: OpenQueueingNetwork = {
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 2 },
        estaciones: balancedNet.estaciones,
      };
      const openSeries = generateOpenAsymptoticSeries(openNet, { numPoints: 10 });
      expect(openSeries).toHaveLength(10);
      expect(openSeries[0].R0).toBeCloseTo(0.6, 6);
      for (const pt of openSeries) {
        expect(pt.R0).not.toBeNull();
        expect(Number.isFinite(pt.R0!)).toBe(true);
      }
    });
  });

  describe('Algoritmo MVA exacto (mva.ts)', () => {
    it('coincide con solvenet.c en examples/red_cerrada_interactiva.xml (NT = 2, Z = 2)', () => {
      const network = fromXML(readExample('red_cerrada_interactiva.xml'));
      if (network.tipo !== 'cerrada') throw new Error('Se esperaba red cerrada');

      const res = solveClosedNetworkMVA(network);
      expect(res.iteraciones).toHaveLength(2);

      // Iteración 1
      expect(res.iteraciones[0].R0).toBeCloseTo(0.32, 6);
      expect(res.iteraciones[0].X0).toBeCloseTo(1 / 2.32, 6);
      expect(res.iteraciones[0].invarianteSumaTrabajos).toBeCloseTo(1, 9);

      // Iteración final (n = 2), contrastada con solvenet.c (diapositivas 71-73)
      expect(res.R0).toBeCloseTo(0.3348, 4);
      expect(res.X0).toBeCloseTo(0.8566, 4);
      expect(res.N0).toBeCloseTo(0.2868, 4);
      expect(res.Nz).toBeCloseTo(1.7132, 4);
      expect(res.iteraciones[1].invarianteSumaTrabajos).toBeCloseTo(2, 9);
      expect(res.limites.puntoSaturacionEntero).toBe(20);

      expect(res.estaciones[0].Ui).toBeCloseTo(0.0857, 4);
      expect(res.estaciones[0].Ni).toBeCloseTo(0.0894, 4);
      expect(res.estaciones[0].Ri).toBeCloseTo(0.0104, 4);
      expect(res.estaciones[0].Xi).toBeCloseTo(8.5659, 4);
      expect(res.estaciones[0].Qi).toBeCloseTo(0.0037, 4);

      expect(res.estaciones[2].Ui).toBeCloseTo(0.1028, 4);
      expect(res.estaciones[2].Ni).toBeCloseTo(0.1081, 4);
      expect(res.estaciones[2].Ri).toBeCloseTo(0.0316, 4);
      expect(res.estaciones[2].Xi).toBeCloseTo(3.4264, 4);
      expect(res.estaciones[2].Qi).toBeCloseTo(0.0053, 4);
      expect(res.estaciones[2].esCuelloBotella).toBe(true);
    });

    it('resuelve los Problemas 7 (interactivo) y 22 (batch) verificando cotas e invariantes', () => {
      // Problema 7: NT = 3, Z = 2, CPU(V=6, S=0.05), Disco(V=5, S=0.08)
      const prob7 = solveClosedNetworkMVA({
        version: '1.0',
        tipo: 'cerrada',
        parametros: { subtipo: 'interactiva', numeroTrabajos: 3, tiempoReflexion: 2 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 6, tiempoServicio: 0.05 },
          { id: 'disco', nombre: 'Disco', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 5, tiempoServicio: 0.08 },
        ],
      });
      expect(prob7.iteraciones.map((it) => it.R0)).toEqual([
        expect.closeTo(0.7, 3),
        expect.closeTo(0.7926, 3),
        expect.closeTo(0.9032, 3),
      ]);
      expect(prob7.iteraciones.map((it) => it.X0)).toEqual([
        expect.closeTo(0.3704, 3),
        expect.closeTo(0.7162, 3),
        expect.closeTo(1.0333, 3),
      ]);
      expect(prob7.estaciones[0].Ui).toBeCloseTo(0.31, 2);
      expect(prob7.estaciones[1].Ui).toBeCloseTo(0.4133, 3);
      expect(prob7.X0).toBeLessThanOrEqual(prob7.limites.cotaProductividadX0! + 1e-12);
      expect(prob7.X0).toBeGreaterThanOrEqual(prob7.limites.cotaPesimistaProductividadX0! - 1e-12);

      // Problema 22: batch (Z = 0), NT = 3, CPU(V=5, S=0.02), Disco(V=4, S=0.05)
      const prob22 = solveClosedNetworkMVA({
        version: '1.0',
        tipo: 'cerrada',
        parametros: { subtipo: 'batch', numeroTrabajos: 3, tiempoReflexion: 0 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 5, tiempoServicio: 0.02 },
          { id: 'disco', nombre: 'Disco', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 4, tiempoServicio: 0.05 },
        ],
      });
      expect(prob22.iteraciones[0].R0).toBeCloseTo(0.3, 4);
      expect(prob22.iteraciones[1].R0).toBeCloseTo(0.4667, 4);
      expect(prob22.iteraciones[2].R0).toBeCloseTo(0.6429, 4);
      expect(prob22.iteraciones[0].X0).toBeCloseTo(10 / 3, 4);
      expect(prob22.iteraciones[1].X0).toBeCloseTo(30 / 7, 4);
      expect(prob22.iteraciones[2].X0).toBeCloseTo(14 / 3, 4);
      expect(prob22.estaciones[0].Ui).toBeCloseTo(0.4667, 4);
      expect(prob22.estaciones[1].Ui).toBeCloseTo(0.9333, 4);
      expect(prob22.Nz).toBe(0);
    });

    it('soporta estaciones de retardo puro (delay / infinitos servidores) en MVA y abiertas', () => {
      // Modelar Z = 2 s como una estación explícita de retardo (V=1, S=2) con Z=0 debe dar el mismo X0
      const withExplicitDelay = solveClosedNetworkMVA({
        version: '1.0',
        tipo: 'cerrada',
        parametros: { subtipo: 'batch', numeroTrabajos: 3, tiempoReflexion: 0 },
        estaciones: [
          { id: 'terminales', nombre: 'Terminales', tipoServidor: 'retardo', numeroServidores: 1, razonVisita: 1, tiempoServicio: 2 },
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 6, tiempoServicio: 0.05 },
          { id: 'disco', nombre: 'Disco', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 5, tiempoServicio: 0.08 },
        ],
      });
      // Debe coincidir con Problema 7: X0(3) ≈ 1.0333, N_terminales = Nz ≈ 2.0666, Q_terminales = 0, W_terminales = 0
      expect(withExplicitDelay.X0).toBeCloseTo(1.0333, 3);
      expect(withExplicitDelay.estaciones[0].Qi).toBe(0);
      expect(withExplicitDelay.estaciones[0].Wi).toBe(0);
      expect(withExplicitDelay.estaciones[0].Ri).toBe(2);
      expect(withExplicitDelay.estaciones[0].esCuelloBotella).toBe(false);

      // En red abierta, una estación retardo con lambda0 * D > 1 no se satura
      const openDelay = solveOpenNetwork({
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 5 },
        estaciones: [
          { id: 'enlace', nombre: 'Latencia WAN', tipoServidor: 'retardo', numeroServidores: 1, razonVisita: 1, tiempoServicio: 0.5 },
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 1, tiempoServicio: 0.1 },
        ],
      });
      expect(openDelay.estable).toBe(true);
      expect(openDelay.estaciones[0].saturada).toBe(false);
      expect(openDelay.estaciones[0].Wi).toBe(0);
      expect(openDelay.estaciones[0].Ni).toBeCloseTo(2.5, 6);
      expect(openDelay.R0).toBeCloseTo(0.5 + 0.1 / 0.5, 6);
    });

    it('soporta estaciones multiservidor (Erlang-C en abiertas y Reiser-Lavenberg en MVA)', () => {
      // M/M/2 abierta: lambda0 = 1, V = 1, S = 1 -> a = 1, rho = 0.5, P_Q = 1/3, W = 1/3, R = 4/3
      const openM2 = solveOpenNetwork({
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 1 },
        estaciones: [
          { id: 'bipro', nombre: 'Biprocesador', tipoServidor: 'multiservidor', numeroServidores: 2, razonVisita: 1, tiempoServicio: 1 },
        ],
      });
      expect(openM2.estable).toBe(true);
      expect(openM2.estaciones[0].Ui).toBeCloseTo(0.5, 6);
      expect(openM2.estaciones[0].Wi).toBeCloseTo(1 / 3, 6);
      expect(openM2.estaciones[0].Ri).toBeCloseTo(4 / 3, 6);
      expect(openM2.R0).toBeCloseTo(4 / 3, 6);

      // En MVA con N_T = 2 y 2 servidores (V=1, S=1, Z=0): nunca hay cola -> R0(1) = R0(2) = 1
      const closedM2 = solveClosedNetworkMVA({
        version: '1.0',
        tipo: 'cerrada',
        parametros: { subtipo: 'batch', numeroTrabajos: 2, tiempoReflexion: 0 },
        estaciones: [
          { id: 'bipro', nombre: 'Biprocesador', tipoServidor: 'multiservidor', numeroServidores: 2, razonVisita: 1, tiempoServicio: 1 },
        ],
      });
      expect(closedM2.iteraciones[0].R0).toBeCloseTo(1, 6);
      expect(closedM2.iteraciones[1].R0).toBeCloseTo(1, 6);
      expect(closedM2.X0).toBeCloseTo(2, 6);
      expect(closedM2.estaciones[0].Qi).toBeCloseTo(0, 6);
    });
  });

  describe('Casos borde y errores de validación', () => {
    it('maneja correctamente N_T = 1 y estaciones con V_i = 0 o S_i = 0', () => {
      const nt1 = solveClosedNetworkMVA({
        version: '1.0',
        tipo: 'cerrada',
        parametros: { subtipo: 'interactiva', numeroTrabajos: 1, tiempoReflexion: 4 },
        estaciones: [
          { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 5, tiempoServicio: 0.1 },
          { id: 'inactiva', nombre: 'Sin visitas', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 0, tiempoServicio: 0.2 },
          { id: 'instantanea', nombre: 'Servicio nulo', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 3, tiempoServicio: 0 },
        ],
      });
      expect(nt1.R0).toBeCloseTo(0.5, 6);
      expect(nt1.X0).toBeCloseTo(1 / 4.5, 6);
      expect(nt1.estaciones[1].Xi).toBe(0);
      expect(nt1.estaciones[1].Ui).toBe(0);
      expect(nt1.estaciones[2].Ri).toBe(0);
      expect(nt1.estaciones[2].Ni).toBe(0);

      const openZero = solveOpenNetwork({
        version: '1.0',
        tipo: 'abierta',
        parametros: { tasaLlegada: 2 },
        estaciones: [
          { id: 'zero', nombre: 'Nula', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 0, tiempoServicio: 0 },
        ],
      });
      expect(openZero.estable).toBe(true);
      expect(openZero.R0).toBe(0);
      expect(openZero.N0).toBe(0);
      expect(openZero.lambdaMax).toBeNull();
    });

    it('rechaza redes inválidas o incompatibles con errores descriptivos', () => {
      expect(() =>
        solveClosedNetworkMVA({
          version: '1.0',
          tipo: 'cerrada',
          parametros: { subtipo: 'batch', numeroTrabajos: 2, tiempoReflexion: 0 },
          estaciones: [
            { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 1, tiempoServicio: 0 },
          ],
        }),
      ).toThrow(NetworkValidationError);

      expect(() =>
        solveOpenNetwork({
          version: '1.0',
          tipo: 'abierta',
          parametros: { tasaLlegada: -1 },
          estaciones: [
            { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 1, tiempoServicio: 0.1 },
          ],
        }),
      ).toThrow(NetworkValidationError);

      expect(() =>
        solveClosedNetworkMVA({
          version: '1.0',
          tipo: 'abierta',
          parametros: { tasaLlegada: 1 },
          estaciones: [
            { id: 'cpu', nombre: 'CPU', tipoServidor: 'unico', numeroServidores: 1, razonVisita: 1, tiempoServicio: 0.1 },
          ],
        } as unknown as ClosedQueueingNetwork),
      ).toThrow(NetworkValidationError);
    });
  });
});
