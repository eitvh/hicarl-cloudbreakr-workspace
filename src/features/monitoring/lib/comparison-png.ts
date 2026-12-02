export function comparisonPng(table: HTMLTableElement, zone: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const rows = Array.from(table.rows, row => Array.from(row.cells, cell => cell.innerText.trim()));
  const widths = rows[0].map((_, i) => i === 0 ? 202 : 248);
  const width = widths.reduce((sum, w) => sum + w, 48);
  ctx.font = '15px system-ui';
  const wrap = (text: string, max: number) => {
    const lines: string[] = [];
    for (const paragraph of text.split(/\n+/)) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        if (line && ctx.measureText(line + ' ' + word).width > max) {
          lines.push(line);
          line = '';
        }
        line = line ? line + ' ' + word : word;
      }
      lines.push(line);
    }
    return lines;
  }
  const layout = rows.map(row => row.map((cell, i) => wrap(cell, widths[i] - 28)));
  const heights = layout.map(row => 22 + Math.max(...row.map(lines => lines.length)) * 21);
  canvas.width = width * 2;
  canvas.height = (106 + heights.reduce((sum, height) => sum + height, 0)) * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = '#19191c';
  ctx.fillRect(0, 0, width, canvas.height / 2);
  ctx.fillStyle = '#fff';
  ctx.font = '600 24px system-ui';
  ctx.fillText('Job comparison', 24, 37);
  ctx.fillStyle = '#c4c4cc';
  ctx.font = '14px system-ui';
  ctx.fillText('Estimated costs in USD  |  ' + zone, 24, 62);
  let y = 82;
  layout.forEach((row, index) => {
    const total = index === layout.length - 1;
    ctx.fillStyle = total ? '#243348' : index % 2 ? '#242428' : '#202024';
    ctx.fillRect(24, y, width - 48, heights[index]);
    let x = 24;
    row.forEach((lines, col) => {
      ctx.fillStyle = '#f3f3f5';
      ctx.font = (total || !col || !index ? '600 ' : '') + '15px system-ui';
      lines.forEach((line, i) => ctx.fillText(line, x + 12, y + 26 + i * 21, widths[col] - 24));
      x += widths[col];
    });
    y += heights[index];
  });
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png'));
}
