import originalWordmark from './tantiya-wordmark.png';

export const wordmarkWidth = 1746;
export const wordmarkHeight = 488;

// The artwork's navy, slate and amber faces occupy separate red-channel ranges.
// Remap those ranges while retaining the original shape and alpha.
const recolor = `<filter id="dark-palette" color-interpolation-filters="sRGB">
  <feColorMatrix type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 1 0"/>
  <feComponentTransfer>
    <feFuncR type="discrete" tableValues=".94 .52 .52 .52 .52 .52 .96 .96"/>
    <feFuncG type="discrete" tableValues=".96 .63 .63 .63 .63 .63 .67 .67"/>
    <feFuncB type="discrete" tableValues="1 .80 .80 .80 .80 .80 .16 .16"/>
  </feComponentTransfer>
</filter>`;

// Compose the original mark and lettering on one baseline. The stepped crop
// removes the printed T's crossbar while keeping the left edge of the a.
function createWordmark(dark = false) {
  const lockup = `<svg xmlns="http://www.w3.org/2000/svg" width="${wordmarkWidth}" height="${wordmarkHeight}" viewBox="0 174 ${wordmarkWidth} ${wordmarkHeight}">
  <defs>
    <image id="artwork" width="2172" height="724" href="${originalWordmark}"/>
    <clipPath id="mark"><rect x="30" y="108" width="556" height="508"/></clipPath>
    <clipPath id="letters"><path d="M886 195H2140V660H818V303H886Z"/></clipPath>
    ${dark ? recolor : ''}
  </defs>
  <g${dark ? ' filter="url(#dark-palette)"' : ''}>
    <g transform="translate(-24 100) scale(.74)"><use href="#artwork" clip-path="url(#mark)"/></g>
    <g transform="translate(-403 0)"><use href="#artwork" clip-path="url(#letters)"/></g>
  </g>
</svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(lockup);
}

const lightWordmark = createWordmark();
let darkWordmark;
export function wordmarkForTheme(dark) {
  return dark ? (darkWordmark ??= createWordmark(true)) : lightWordmark;
}

export async function wordmarkForPdf() {
  const image = new Image();
  image.src = lightWordmark;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = 620;
  canvas.height = Math.round(canvas.width * wordmarkHeight / wordmarkWidth);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
