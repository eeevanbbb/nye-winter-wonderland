// A tiny PDF writer: renders each page (an SVG string) to a greyscale image and packs the pages into one
// US Letter PDF. No libraries: images are deflated with the browser's CompressionStream.

const enc = new TextEncoder();

async function svgToGray(svg, W, H) {
  const sized = svg.replace('<svg ', `<svg width="${W}" height="${H}" `);
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H);
    for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    return g;
  } finally { URL.revokeObjectURL(url); }
}

const deflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());

// pages: array of SVG strings (850 x 1100 viewBox). Returns a Blob (application/pdf).
export async function makePdf(pages, { dpi = 240, onProgress = () => {} } = {}) {
  const W = Math.round(8.5 * dpi), H = Math.round(11 * dpi);
  const parts = [], offsets = [];
  let offset = 0;
  const push = (data) => { const b = typeof data === 'string' ? enc.encode(data) : data; parts.push(b); offset += b.length; };
  const obj = (n, ...body) => { offsets[n] = offset; push(`${n} 0 obj\n`); for (const b of body) push(b); push('\nendobj\n'); };

  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // %PDF-1.4 + binary marker
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = [];
  for (let i = 0; i < pages.length; i++) {
    onProgress(i, pages.length);
    const n = 3 + i * 3;
    const img = await deflate(await svgToGray(pages[i], W, H));
    const content = 'q 612 0 0 792 0 0 cm /Im0 Do Q';
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.length} >>\nstream\n`, img, '\nendstream');
    kids.push(`${n} 0 R`);
  }
  obj(2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`);
  const size = 3 + pages.length * 3, xref = offset;
  let x = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let n = 1; n < size; n++) x += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  push(`${x}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  onProgress(pages.length, pages.length);
  return new Blob(parts, { type: 'application/pdf' });
}
