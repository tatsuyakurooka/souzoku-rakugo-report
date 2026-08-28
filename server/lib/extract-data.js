import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_PATH = path.resolve(__dirname, '../../相続落語_会場視察チェックリスト.html');

export async function extractDataFromHtml(htmlPath = HTML_PATH) {
  const html = await fs.readFile(htmlPath, 'utf8');
  const markerMatch = html.match(/(?:const|let|var) DATA = /);
  if (!markerMatch) throw new Error('DATA block not found in HTML');
  const start = html.indexOf(markerMatch[0]);
  const marker = markerMatch[0];

  let i = start + marker.length;
  let depth = 0;
  let started = false;
  for (; i < html.length; i++) {
    const ch = html[i];
    if (ch === '{') {
      depth++;
      started = true;
    } else if (ch === '}') {
      depth--;
      if (started && depth === 0) {
        i++;
        break;
      }
    }
  }

  const objectCode = html.slice(start + marker.length, i);
  // eslint-disable-next-line no-new-func
  return new Function(`return (${objectCode})`)();
}
