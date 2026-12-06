import originalWordmark from './tantiya-wordmark.png';

export const wordmarkWidth = 1746;
export const wordmarkHeight = 488;

// Compose the original mark and lettering on one baseline. The stepped crop
// removes the printed T's crossbar while keeping the left edge of the a.
const lockup = `<svg xmlns="http://www.w3.org/2000/svg" width="${wordmarkWidth}" height="${wordmarkHeight}" viewBox="0 174 ${wordmarkWidth} ${wordmarkHeight}">
  <defs>
    <image id="artwork" width="2172" height="724" href="${originalWordmark}"/>
    <clipPath id="mark"><rect x="30" y="108" width="556" height="508"/></clipPath>
    <clipPath id="letters"><path d="M886 195H2140V660H818V303H886Z"/></clipPath>
  </defs>
  <g transform="translate(-24 100) scale(.74)"><use href="#artwork" clip-path="url(#mark)"/></g>
  <g transform="translate(-403 0)"><use href="#artwork" clip-path="url(#letters)"/></g>
</svg>`;

export const wordmark = 'data:image/svg+xml,' + encodeURIComponent(lockup);

export async function wordmarkForPdf() {
  const image = new Image();
  image.src = wordmark;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = 620;
  canvas.height = Math.round(canvas.width * wordmarkHeight / wordmarkWidth);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
