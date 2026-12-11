import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { QueueingNetwork } from '../src/models/index.ts';
import {
  NetworkValidationError,
  XMLParseError,
  fromXML,
  toXML,
} from '../src/persistence/index.ts';

function readExample(filename: string): string {
  return readFileSync(resolve(process.cwd(), 'examples', filename), 'utf-8');
}

describe('Persistencia XML de redes de colas', () => {
  it('parsea y valida correctamente examples/red_abierta.xml y conserva datos en round-trip', () => {
    const xml = readExample('red_abierta.xml');
    const network = fromXML(xml);

    expect(network.tipo).toBe('abierta');
    if (network.tipo !== 'abierta') throw new Error('Se esperaba red abierta');

    expect(network.metadatos?.nombre).toBe('Servidor transaccional (Red abierta)');
    expect(network.metadatos?.unidadTiempo).toBe('s');
    expect(network.parametros.tasaLlegada).toBe(5);
    expect(network.estaciones).toHaveLength(3);
    expect(network.estaciones[0]).toEqual({
      id: 'cpu',
      nombre: 'Procesador (CPU)',
      tipoServidor: 'unico',
      numeroServidores: 1,
      razonVisita: 9,
      tiempoServicio: 0.012,
    });

    const serialized = toXML(network);
    const reparsed = fromXML(serialized);
    expect(reparsed).toEqual(network);
  });

  it('parsea y valida correctamente examples/red_cerrada_interactiva.xml y conserva datos en round-trip', () => {
    const xml = readExample('red_cerrada_interactiva.xml');
    const network = fromXML(xml);

    expect(network.tipo).toBe('cerrada');
    if (network.tipo !== 'cerrada') throw new Error('Se esperaba red cerrada');

    expect(network.parametros).toEqual({
      subtipo: 'interactiva',
      numeroTrabajos: 2,
      tiempoReflexion: 2,
    });
    expect(network.estaciones).toHaveLength(3);
    expect(network.estaciones.map((e) => e.id)).toEqual(['cpu', 'disco1', 'disco2']);

    const serialized = toXML(network);
    const reparsed = fromXML(serialized);
    expect(reparsed).toEqual(network);
  });

  it('conserva caracteres especiales XML y medidas operacionales opcionales en round-trip', () => {
    const network: QueueingNetwork = {
      version: '1.0',
      tipo: 'cerrada',
      metadatos: {
        nombre: 'Red "Batch" & Pruebas <CPU/Disco>',
        descripcion: "Comprobación de entidades 'especiales' & medidas",
        unidadTiempo: 's',
      },
      parametros: {
        subtipo: 'batch',
        numeroTrabajos: 3,
        tiempoReflexion: 0,
      },
      estaciones: [
        {
          id: 'cpu',
          nombre: 'CPU & Caché',
          tipoServidor: 'unico',
          numeroServidores: 1,
          razonVisita: 5,
          tiempoServicio: 0.02,
          medidas: {
            periodoT: 300,
            llegadasAi: 610,
            completadosCi: 600,
            tiempoOcupadoBi: 210,
          },
        },
      ],
    };

    const xml = toXML(network);
    const reparsed = fromXML(xml);
    expect(reparsed).toEqual(network);
  });

  it('rechaza valores negativos y parámetros inválidos', () => {
    const negativeRateXml = readExample('red_abierta.xml').replace(
      '<tasaLlegada>5</tasaLlegada>',
      '<tasaLlegada>-2</tasaLlegada>',
    );
    expect(() => fromXML(negativeRateXml)).toThrow(NetworkValidationError);

    const negativeServiceXml = readExample('red_abierta.xml').replace(
      '<tiempoServicio>0.012</tiempoServicio>',
      '<tiempoServicio>-0.01</tiempoServicio>',
    );
    expect(() => fromXML(negativeServiceXml)).toThrow(NetworkValidationError);

    const invalidJobsXml = readExample('red_cerrada_interactiva.xml').replace(
      '<numeroTrabajos>2</numeroTrabajos>',
      '<numeroTrabajos>2.5</numeroTrabajos>',
    );
    expect(() => fromXML(invalidJobsXml)).toThrow(NetworkValidationError);
  });

  it('rechaza estaciones duplicadas o red sin estaciones', () => {
    const duplicateStationXml = readExample('red_abierta.xml').replace(
      'id="disco1"',
      'id="cpu"',
    );
    expect(() => fromXML(duplicateStationXml)).toThrow(NetworkValidationError);

    const emptyStationsXml = `<?xml version="1.0" encoding="UTF-8"?>
<redColas version="1.0" tipo="abierta">
  <parametros><tasaLlegada>1</tasaLlegada></parametros>
  <estaciones></estaciones>
</redColas>`;
    expect(() => fromXML(emptyStationsXml)).toThrow(NetworkValidationError);
  });

  it('rechaza datos inconsistentes entre tipo de red, subtipo, servidores y medidas', () => {
    const openWithClosedParams = `<?xml version="1.0" encoding="UTF-8"?>
<redColas version="1.0" tipo="abierta">
  <parametros>
    <tasaLlegada>2</tasaLlegada>
    <numeroTrabajos>5</numeroTrabajos>
  </parametros>
  <estaciones>
    <estacion id="cpu" nombre="CPU">
      <razonVisita>1</razonVisita>
      <tiempoServicio>0.1</tiempoServicio>
    </estacion>
  </estaciones>
</redColas>`;
    expect(() => fromXML(openWithClosedParams)).toThrow(XMLParseError);

    const batchWithThinkTime = `<?xml version="1.0" encoding="UTF-8"?>
<redColas version="1.0" tipo="cerrada">
  <parametros>
    <subtipo>batch</subtipo>
    <numeroTrabajos>4</numeroTrabajos>
    <tiempoReflexion>5</tiempoReflexion>
  </parametros>
  <estaciones>
    <estacion id="cpu" nombre="CPU">
      <razonVisita>1</razonVisita>
      <tiempoServicio>0.1</tiempoServicio>
    </estacion>
  </estaciones>
</redColas>`;
    expect(() => fromXML(batchWithThinkTime)).toThrow(NetworkValidationError);

    const busyExceedsPeriod = `<?xml version="1.0" encoding="UTF-8"?>
<redColas version="1.0" tipo="abierta">
  <parametros><tasaLlegada>1</tasaLlegada></parametros>
  <estaciones>
    <estacion id="cpu" nombre="CPU">
      <tipoServidor>unico</tipoServidor>
      <numeroServidores>1</numeroServidores>
      <razonVisita>1</razonVisita>
      <tiempoServicio>0.1</tiempoServicio>
      <medidas>
        <periodoT>10</periodoT>
        <llegadasAi>5</llegadasAi>
        <completadosCi>5</completadosCi>
        <tiempoOcupadoBi>12</tiempoOcupadoBi>
      </medidas>
    </estacion>
  </estaciones>
</redColas>`;
    expect(() => fromXML(busyExceedsPeriod)).toThrow(NetworkValidationError);
  });

  it('rechaza XML mal formado o con raíz incorrecta', () => {
    expect(() => fromXML('')).toThrow(XMLParseError);
    expect(() => fromXML('<redColas version="1.0" tipo="abierta">')).toThrow(XMLParseError);
    expect(() => fromXML('<otraRaiz></otraRaiz>')).toThrow(XMLParseError);
    expect(() =>
      fromXML('<redColas version="1.0" tipo="abierta"><parametros></estaciones></redColas>'),
    ).toThrow(XMLParseError);
  });
});
