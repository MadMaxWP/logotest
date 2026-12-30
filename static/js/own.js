// files from the computer, kept in this tab only
export const own = {};
export const isMine = value => value.startsWith('mine:');
export const nameOf = value => value.replace(/^mine:\d+x\d+:/, '');

const number = text => (/^\d+(\.\d+)?(px)?$/.test(text || '') ? parseFloat(text) : 0);

async function size(file) {
  const svg = new DOMParser().parseFromString(await file.text(), 'image/svg+xml').documentElement;
  if (svg.nodeName !== 'svg') return [0, 0];
  const box = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const sides = [number(svg.getAttribute('width')), number(svg.getAttribute('height'))];
  return sides[0] && sides[1] ? sides : [box[2] || 0, box[3] || 0];
}

export async function read(file) {
  if (!/\.svg$/i.test(file.name)) throw new Error('Logos have to be SVG files.');
  if (file.size > 2e6) throw new Error('This file is larger than 2 MB.');
  const url = await new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result);
    reader.onerror = () => failed(new Error('This file could not be read.'));
    reader.readAsDataURL(file);
  });
  const [width, height] = (await size(file)).map(side => Math.ceil(side));
  if (!width || !height) throw new Error('This is not an SVG file, or it has no size.');
  return { value: 'mine:' + width + 'x' + height + ':' + file.name, url };
}
