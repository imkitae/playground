/**
 * Shorts Safe-Zone 2D Caption Overlay renderer.
 * Draws crisp auto-wrapped Korean/English captions with keyword highlights,
 * char-by-char entrance pop, and emotion-driven micro-motion.
 */

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function buildHighlightMask(text, highlights = []) {
  const mask = new Uint8Array(text.length);
  for (const kw of highlights) {
    if (!kw) continue;
    let idx = text.indexOf(kw);
    while (idx !== -1) {
      for (let i = idx; i < idx + kw.length; i++) mask[i] = 1;
      idx = text.indexOf(kw, idx + kw.length);
    }
  }
  return mask;
}

export function createCaptionOverlay(container) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:8;';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let logicalW = 720;
  let logicalH = 1280;

  function resize(w, h) {
    logicalW = Math.max(1, Math.floor(w || 720));
    logicalH = Math.max(1, Math.floor(h || 1280));
    canvas.width = logicalW;
    canvas.height = logicalH;
  }

  function render(compiledShot, localT) {
    ctx.clearRect(0, 0, logicalW, logicalH);
    const dlg = compiledShot?.dialogue;
    if (!dlg || !dlg.text) return;

    const text = dlg.text;
    const accent = dlg.accent || '#38bdf8';
    const emotion = dlg.emotion || 'confident';
    const fontSize = Math.round(logicalW * 0.056);
    const lineHeight = Math.round(fontSize * 1.32);
    const maxTextWidth = logicalW * 0.78;

    ctx.save();
    ctx.font = `900 ${fontSize}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const lines = wrapLines(ctx, text, maxTextWidth);
    const totalH = lines.length * lineHeight;
    // YouTube Shorts safe zone: ~72% down (above bottom title/channel bar)
    let baseY = logicalH * 0.71 - totalH * 0.5;
    let offsetX = 0;

    // Subtle emotion motion on entry
    const entry = Math.min(1, localT / 0.22);
    const scalePop = 0.92 + 0.08 * (1 - Math.pow(1 - entry, 3));
    if (emotion === 'shock' && localT < 0.45) {
      offsetX = Math.sin(localT * 68) * (1 - localT / 0.45) * 6;
    } else if (emotion === 'cheer') {
      baseY += Math.sin(localT * 7.5) * 3.5;
    }

    // Soft backdrop pill
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const padX = Math.round(fontSize * 0.52);
    const padY = Math.round(fontSize * 0.34);
    const pillW = maxLineW + padX * 2;
    const pillH = totalH + padY * 2;
    const pillX = (logicalW - pillW) * 0.5 + offsetX;
    const pillY = baseY - padY;

    ctx.translate(logicalW * 0.5, baseY + totalH * 0.5);
    ctx.scale(scalePop, scalePop);
    ctx.translate(-logicalW * 0.5, -(baseY + totalH * 0.5));

    ctx.fillStyle = 'rgba(10, 14, 24, 0.62)';
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(fontSize * 0.42));
    ctx.fill();

    // Accent bar on left
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(pillX + 6, pillY + 10, 5, pillH - 20, 3);
    ctx.fill();

    const mask = buildHighlightMask(text, dlg.highlight);
    let globalCharCursor = 0;
    const revealChars = Math.floor(Math.max(4, (localT + 0.12) * 32));

    lines.forEach((line, lineIdx) => {
      const lineW = ctx.measureText(line).width;
      let x = (logicalW - lineW) * 0.5 + offsetX;
      const y = baseY + lineIdx * lineHeight + lineHeight * 0.5;

      // Sync cursor to substring in original text
      const found = text.indexOf(line, globalCharCursor);
      if (found !== -1) globalCharCursor = found;

      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        const chW = ctx.measureText(ch).width;
        const absIdx = globalCharCursor + i;
        if (absIdx > revealChars) break;

        const isHl = mask[absIdx] === 1;
        ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.15));
        ctx.strokeStyle = 'rgba(8, 12, 20, 0.92)';
        ctx.lineJoin = 'round';
        ctx.strokeText(ch, x, y);

        ctx.fillStyle = isHl ? accent : '#f8fafc';
        ctx.fillText(ch, x, y);
        x += chW;
      }
      globalCharCursor += line.length;
    });

    ctx.restore();
  }

  function dispose() {
    canvas.remove();
  }

  return {
    canvas,
    resize,
    render,
    dispose,
  };
}
