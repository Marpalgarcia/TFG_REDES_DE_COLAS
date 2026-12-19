import type { QueueingNetwork } from '../models/index.ts';
import {
  NetworkValidationError,
  XMLParseError,
  fromXML,
  toXML,
} from '../persistence/index.ts';

function sanitizeFileName(name: string): string {
  const clean = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'red_de_colas';
}

/**
 * Lee un archivo XML seleccionado por el usuario mediante `FileReader` y lo
 * valida con `fromXML`.
 */
export function openXmlFile(
  file: File,
  onLoaded: (network: QueueingNetwork, fileName: string) => void,
  onError: (message: string) => void,
): void {
  const reader = new FileReader();

  reader.onload = () => {
    try {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const network = fromXML(content);
      onLoaded(network, file.name);
    } catch (err) {
      if (err instanceof XMLParseError || err instanceof NetworkValidationError) {
        onError(err.message);
      } else {
        onError(`No se pudo leer el archivo XML: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  reader.onerror = () => {
    onError(`Error al leer el archivo "${file.name}".`);
  };

  reader.readAsText(file, 'UTF-8');
}

/**
 * Serializa la red actual a XML con `toXML` y lanza una descarga en el navegador
 * usando `Blob`.
 */
export function downloadNetworkXml(network: QueueingNetwork, customName?: string): void {
  const xml = toXML(network);
  const baseName = customName ?? network.metadatos?.nombre ?? `red_${network.tipo}`;
  const fileName = `${sanitizeFileName(baseName)}.xml`;

  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
