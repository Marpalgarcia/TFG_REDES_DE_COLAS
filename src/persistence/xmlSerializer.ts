import type {
  ClosedNetworkSubtype,
  NetworkMetadata,
  OperationalMeasurements,
  QueueingNetwork,
  ServerType,
  ServiceStation,
  TimeUnit,
} from '../models/index.ts';
import { validateQueueingNetwork } from './xmlValidator.ts';

/**
 * Error lanzado cuando el documento XML está mal formado o incumple el esquema esperado.
 */
export class XMLParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'XMLParseError';
  }
}

interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  children: XmlElement[];
  text: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(value: string): string {
  return value.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (full, entity: string) => {
    switch (entity) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default: {
        if (entity.startsWith('#x') || entity.startsWith('#X')) {
          const code = Number.parseInt(entity.slice(2), 16);
          return Number.isNaN(code) ? full : String.fromCodePoint(code);
        }
        if (entity.startsWith('#')) {
          const code = Number.parseInt(entity.slice(1), 10);
          return Number.isNaN(code) ? full : String.fromCodePoint(code);
        }
        return full;
      }
    }
  });
}

function parseAttributes(rawAttrs: string, tagName: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([A-Za-z_][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let consumed = '';
  let match: RegExpExecArray | null;

  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const [, attrName, , doubleVal, singleVal] = match;
    if (attrName in attrs) {
      throw new XMLParseError(`Atributo duplicado "${attrName}" en la etiqueta <${tagName}>.`);
    }
    attrs[attrName] = unescapeXml(doubleVal ?? singleVal ?? '');
    consumed += match[0];
  }

  const leftover = rawAttrs.replace(attrRegex, '').trim();
  if (leftover.length > 0) {
    throw new XMLParseError(`Atributos mal formados en la etiqueta <${tagName}>: "${leftover}".`);
  }
  void consumed;
  return attrs;
}

function parseXmlDocument(xmlInput: string): XmlElement {
  if (typeof xmlInput !== 'string' || xmlInput.trim().length === 0) {
    throw new XMLParseError('El contenido XML está vacío.');
  }

  // Eliminar BOM si existe
  let source = xmlInput.replace(/^\uFEFF/, '').trim();

  // Validar y retirar declaración <?xml ...?> si está al inicio
  if (source.startsWith('<?xml')) {
    const declEnd = source.indexOf('?>');
    if (declEnd === -1) {
      throw new XMLParseError('Declaración XML sin cierre "?>".');
    }
    source = source.slice(declEnd + 2).trim();
  }

  const stack: XmlElement[] = [];
  let root: XmlElement | null = null;
  let cursor = 0;

  while (cursor < source.length) {
    const nextLt = source.indexOf('<', cursor);
    if (nextLt === -1) {
      const trailing = source.slice(cursor).trim();
      if (trailing.length > 0) {
        throw new XMLParseError(`Texto inesperado fuera del elemento raíz: "${trailing}".`);
      }
      break;
    }

    if (nextLt > cursor) {
      const textChunk = source.slice(cursor, nextLt);
      if (stack.length === 0) {
        if (textChunk.trim().length > 0) {
          throw new XMLParseError(`Texto inesperado fuera del elemento raíz: "${textChunk.trim()}".`);
        }
      } else {
        stack[stack.length - 1].text += unescapeXml(textChunk);
      }
    }

    // Comentario <!-- ... -->
    if (source.startsWith('<!--', nextLt)) {
      const commentEnd = source.indexOf('-->', nextLt + 4);
      if (commentEnd === -1) {
        throw new XMLParseError('Comentario XML sin cierre "-->".');
      }
      cursor = commentEnd + 3;
      continue;
    }

    // Instrucción de procesamiento inesperada
    if (source.startsWith('<?', nextLt)) {
      throw new XMLParseError('Instrucción de procesamiento XML inesperada.');
    }

    const nextGt = source.indexOf('>', nextLt + 1);
    if (nextGt === -1) {
      throw new XMLParseError('Etiqueta XML sin cierre ">".');
    }

    const rawTag = source.slice(nextLt + 1, nextGt).trim();
    if (rawTag.length === 0) {
      throw new XMLParseError('Etiqueta XML vacía "<>".');
    }

    // Etiqueta de cierre </nombre>
    if (rawTag.startsWith('/')) {
      const closingName = rawTag.slice(1).trim();
      const current = stack.pop();
      if (!current) {
        throw new XMLParseError(`Etiqueta de cierre inesperada </${closingName}>.`);
      }
      if (current.name !== closingName) {
        throw new XMLParseError(
          `Etiqueta de cierre </${closingName}> no coincide con <${current.name}>.`,
        );
      }
      cursor = nextGt + 1;
      continue;
    }

    const isSelfClosing = rawTag.endsWith('/');
    const tagBody = isSelfClosing ? rawTag.slice(0, -1).trim() : rawTag;
    const spaceIdx = tagBody.search(/\s/);
    const tagName = spaceIdx === -1 ? tagBody : tagBody.slice(0, spaceIdx);
    const rawAttrs = spaceIdx === -1 ? '' : tagBody.slice(spaceIdx + 1);

    if (!/^[A-Za-z_][\w:.-]*$/.test(tagName)) {
      throw new XMLParseError(`Nombre de etiqueta XML inválido: "${tagName}".`);
    }

    if (stack.length === 0 && root !== null) {
      throw new XMLParseError(`Múltiples elementos raíz detectados: <${tagName}>.`);
    }

    const element: XmlElement = {
      name: tagName,
      attributes: parseAttributes(rawAttrs, tagName),
      children: [],
      text: '',
    };

    if (stack.length === 0) {
      root = element;
    } else {
      stack[stack.length - 1].children.push(element);
    }

    if (!isSelfClosing) {
      stack.push(element);
    }

    cursor = nextGt + 1;
  }

  if (stack.length > 0) {
    throw new XMLParseError(`Etiqueta <${stack[stack.length - 1].name}> sin cerrar.`);
  }

  if (!root) {
    throw new XMLParseError('No se encontró ningún elemento raíz en el XML.');
  }

  return root;
}

function findChild(parent: XmlElement, name: string): XmlElement | undefined {
  return parent.children.find((child) => child.name === name);
}

function getChildText(parent: XmlElement, name: string): string | undefined {
  const el = findChild(parent, name);
  return el ? el.text.trim() : undefined;
}

function parseRequiredNumber(parent: XmlElement, tagName: string, context: string): number {
  const raw = getChildText(parent, tagName);
  if (raw === undefined || raw.length === 0) {
    throw new XMLParseError(`Falta la etiqueta obligatoria <${tagName}> en ${context}.`);
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new XMLParseError(`Valor numérico inválido en <${tagName}> (${context}): "${raw}".`);
  }
  return value;
}

function parseOptionalNumber(parent: XmlElement, tagName: string, context: string): number | undefined {
  const el = findChild(parent, tagName);
  if (!el) return undefined;
  const raw = el.text.trim();
  if (raw.length === 0) {
    throw new XMLParseError(`La etiqueta <${tagName}> en ${context} no puede estar vacía.`);
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new XMLParseError(`Valor numérico inválido en <${tagName}> (${context}): "${raw}".`);
  }
  return value;
}

function parseMeasurements(el: XmlElement, stationId: string): OperationalMeasurements {
  const context = `medidas de la estación "${stationId}"`;
  return {
    periodoT: parseRequiredNumber(el, 'periodoT', context),
    llegadasAi: parseRequiredNumber(el, 'llegadasAi', context),
    completadosCi: parseRequiredNumber(el, 'completadosCi', context),
    tiempoOcupadoBi: parseRequiredNumber(el, 'tiempoOcupadoBi', context),
  };
}

function parseStation(el: XmlElement, index: number): ServiceStation {
  const id = el.attributes.id?.trim() ?? '';
  const nombre = el.attributes.nombre?.trim() ?? '';
  const context = `estación #${index + 1} ("${id || 'sin-id'}")`;

  const rawTipoServidor = getChildText(el, 'tipoServidor') ?? 'unico';
  if (
    rawTipoServidor !== 'unico' &&
    rawTipoServidor !== 'multiservidor' &&
    rawTipoServidor !== 'retardo'
  ) {
    throw new XMLParseError(`Valor inválido en <tipoServidor> (${context}): "${rawTipoServidor}".`);
  }
  const tipoServidor: ServerType = rawTipoServidor;

  const numeroServidoresOpt = parseOptionalNumber(el, 'numeroServidores', context);
  const numeroServidores = numeroServidoresOpt ?? 1;

  const razonVisita = parseRequiredNumber(el, 'razonVisita', context);
  const tiempoServicio = parseRequiredNumber(el, 'tiempoServicio', context);

  const medidasEl = findChild(el, 'medidas');
  const medidas = medidasEl ? parseMeasurements(medidasEl, id) : undefined;

  return {
    id,
    nombre,
    tipoServidor,
    numeroServidores,
    razonVisita,
    tiempoServicio,
    ...(medidas ? { medidas } : {}),
  };
}

function parseMetadata(el: XmlElement): NetworkMetadata {
  const nombre = getChildText(el, 'nombre') ?? '';
  const descripcion = getChildText(el, 'descripcion');
  const autor = getChildText(el, 'autor');
  const rawUnidad = getChildText(el, 'unidadTiempo') ?? 's';
  const fuente = getChildText(el, 'fuente');

  if (rawUnidad !== 's' && rawUnidad !== 'ms') {
    throw new XMLParseError(`Valor inválido en <unidadTiempo>: "${rawUnidad}". Use "s" o "ms".`);
  }
  const unidadTiempo: TimeUnit = rawUnidad;

  return {
    nombre,
    ...(descripcion !== undefined ? { descripcion } : {}),
    ...(autor !== undefined ? { autor } : {}),
    unidadTiempo,
    ...(fuente !== undefined ? { fuente } : {}),
  };
}

/**
 * Serializa una red de colas validada a una cadena XML con codificación UTF-8.
 */
export function toXML(network: QueueingNetwork): string {
  validateQueueingNetwork(network);

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<redColas version="${escapeXml(network.version)}" tipo="${escapeXml(network.tipo)}">`,
  ];

  if (network.metadatos) {
    const m = network.metadatos;
    lines.push('  <metadatos>');
    lines.push(`    <nombre>${escapeXml(m.nombre)}</nombre>`);
    if (m.descripcion !== undefined) {
      lines.push(`    <descripcion>${escapeXml(m.descripcion)}</descripcion>`);
    }
    if (m.autor !== undefined) {
      lines.push(`    <autor>${escapeXml(m.autor)}</autor>`);
    }
    lines.push(`    <unidadTiempo>${escapeXml(m.unidadTiempo)}</unidadTiempo>`);
    if (m.fuente !== undefined) {
      lines.push(`    <fuente>${escapeXml(m.fuente)}</fuente>`);
    }
    lines.push('  </metadatos>');
  }

  lines.push('  <parametros>');
  if (network.tipo === 'abierta') {
    lines.push(`    <tasaLlegada>${network.parametros.tasaLlegada}</tasaLlegada>`);
  } else {
    lines.push(`    <subtipo>${escapeXml(network.parametros.subtipo)}</subtipo>`);
    lines.push(`    <numeroTrabajos>${network.parametros.numeroTrabajos}</numeroTrabajos>`);
    lines.push(`    <tiempoReflexion>${network.parametros.tiempoReflexion}</tiempoReflexion>`);
  }
  lines.push('  </parametros>');

  lines.push('  <estaciones>');
  for (const st of network.estaciones) {
    lines.push(
      `    <estacion id="${escapeXml(st.id)}" nombre="${escapeXml(st.nombre)}">`,
    );
    lines.push(`      <tipoServidor>${escapeXml(st.tipoServidor)}</tipoServidor>`);
    lines.push(`      <numeroServidores>${st.numeroServidores}</numeroServidores>`);
    lines.push(`      <razonVisita>${st.razonVisita}</razonVisita>`);
    lines.push(`      <tiempoServicio>${st.tiempoServicio}</tiempoServicio>`);
    if (st.medidas) {
      lines.push('      <medidas>');
      lines.push(`        <periodoT>${st.medidas.periodoT}</periodoT>`);
      lines.push(`        <llegadasAi>${st.medidas.llegadasAi}</llegadasAi>`);
      lines.push(`        <completadosCi>${st.medidas.completadosCi}</completadosCi>`);
      lines.push(`        <tiempoOcupadoBi>${st.medidas.tiempoOcupadoBi}</tiempoOcupadoBi>`);
      lines.push('      </medidas>');
    }
    lines.push('    </estacion>');
  }
  lines.push('  </estaciones>');
  lines.push('</redColas>');

  return `${lines.join('\n')}\n`;
}

/**
 * Parsea y valida una cadena XML devolviendo el objeto `QueueingNetwork` correspondiente.
 */
export function fromXML(xml: string): QueueingNetwork {
  const root = parseXmlDocument(xml);

  if (root.name !== 'redColas') {
    throw new XMLParseError(`Elemento raíz inválido <${root.name}>. Se esperaba <redColas>.`);
  }

  const version = root.attributes.version;
  if (version !== '1.0') {
    throw new XMLParseError(`Versión XML no soportada: "${version ?? ''}". Se esperaba "1.0".`);
  }

  const tipo = root.attributes.tipo;
  if (tipo !== 'abierta' && tipo !== 'cerrada') {
    throw new XMLParseError(`Atributo tipo inválido en <redColas>: "${tipo ?? ''}".`);
  }

  const metadatosEl = findChild(root, 'metadatos');
  const metadatos = metadatosEl ? parseMetadata(metadatosEl) : undefined;

  const parametrosEl = findChild(root, 'parametros');
  if (!parametrosEl) {
    throw new XMLParseError('Falta la sección obligatoria <parametros>.');
  }

  const estacionesEl = findChild(root, 'estaciones');
  if (!estacionesEl) {
    throw new XMLParseError('Falta la sección obligatoria <estaciones>.');
  }

  const estaciones = estacionesEl.children
    .filter((child) => child.name === 'estacion')
    .map((el, index) => parseStation(el, index));

  let network: QueueingNetwork;

  if (tipo === 'abierta') {
    if (findChild(parametrosEl, 'numeroTrabajos') || findChild(parametrosEl, 'tiempoReflexion')) {
      throw new XMLParseError(
        'Una red abierta no puede incluir <numeroTrabajos> ni <tiempoReflexion> en <parametros>.',
      );
    }
    const tasaLlegada = parseRequiredNumber(parametrosEl, 'tasaLlegada', 'parametros de red abierta');
    network = {
      version: '1.0',
      tipo: 'abierta',
      ...(metadatos ? { metadatos } : {}),
      parametros: { tasaLlegada },
      estaciones,
    };
  } else {
    if (findChild(parametrosEl, 'tasaLlegada')) {
      throw new XMLParseError(
        'Una red cerrada no puede incluir <tasaLlegada> en <parametros>.',
      );
    }
    const numeroTrabajos = parseRequiredNumber(
      parametrosEl,
      'numeroTrabajos',
      'parametros de red cerrada',
    );
    const tiempoReflexionOpt = parseOptionalNumber(
      parametrosEl,
      'tiempoReflexion',
      'parametros de red cerrada',
    );
    const rawSubtipo = getChildText(parametrosEl, 'subtipo');

    let subtipo: ClosedNetworkSubtype;
    if (rawSubtipo !== undefined) {
      if (rawSubtipo !== 'batch' && rawSubtipo !== 'interactiva') {
        throw new XMLParseError(`Valor inválido en <subtipo>: "${rawSubtipo}".`);
      }
      subtipo = rawSubtipo;
    } else {
      subtipo = (tiempoReflexionOpt ?? 0) > 0 ? 'interactiva' : 'batch';
    }

    if (subtipo === 'interactiva' && tiempoReflexionOpt === undefined) {
      throw new XMLParseError(
        'Una red cerrada interactiva requiere la etiqueta <tiempoReflexion>.',
      );
    }

    const tiempoReflexion = tiempoReflexionOpt ?? 0;

    network = {
      version: '1.0',
      tipo: 'cerrada',
      ...(metadatos ? { metadatos } : {}),
      parametros: {
        subtipo,
        numeroTrabajos,
        tiempoReflexion,
      },
      estaciones,
    };
  }

  validateQueueingNetwork(network);
  return network;
}
