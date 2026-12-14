// Convierte la base de datos de libredwg-web en primitivas 2D simples.
// Primitiva: {k:'P', l, c, p:[x0,y0,x1,y1...], z:cerrada} | {k:'F', l, c, p} relleno |
// {k:'T', l, c, x, y, h, r, s, v:'b'|'t'|'m', a:'l'|'c'|'r'} texto | {k:'X', l, p:[x,y]} punto de enganche
const ACI = ['#000000','#ff0000','#ffff00','#00ff00','#00ffff','#0000ff','#ff00ff','#ffffff','#808080','#c0c0c0'];
const hex = (r,g,b) => '#' + [r,g,b].map(v => Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
export function aci(i) {
  i = Math.abs(i | 0);
  if (i <= 9) return ACI[i];
  if (i >= 250) { const g = 51 + (i - 250) * 41; return hex(g,g,g); }
  const h = (Math.floor(i / 10) - 1) * 15, m = i % 10;
  const v = [1,1,.8,.8,.6,.6,.5,.5,.3,.3][m], s = m % 2 ? .5 : 1;
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return hex(f(5)*255, f(3)*255, f(1)*255);
}
const I = [1,0,0,1,0,0];
const mul = (m, n) => [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
const tr = (x,y) => [1,0,0,1,x,y], rot = a => [Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0], sc = (x,y) => [x,0,0,y,0,0];
const R = v => Math.round(v * 1000) / 1000;

function arcPts(cx, cy, r, a0, a1, out) {
  while (a1 <= a0) a1 += Math.PI * 2;
  const n = Math.max(4, Math.ceil((a1 - a0) / (Math.PI * 2) * 64));
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
function bulgePts(v, closed) {
  const out = [], n = v.length;
  for (let i = 0; i < n; i++) {
    const a = v[i], b = v[(i + 1) % n];
    out.push([a.x, a.y]);
    if (!b || (i === n - 1 && !closed)) break;
    const bu = a.bulge || 0;
    if (Math.abs(bu) > 1e-9) {
      const th = 4 * Math.atan(bu), dx = b.x - a.x, dy = b.y - a.y, ch = Math.hypot(dx, dy);
      if (ch > 0) {
        const r = ch / (2 * Math.sin(th / 2)), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const d = r * Math.cos(th / 2), nx = -dy / ch, ny = dx / ch;
        const cx = mx + nx * d, cy = my + ny * d;
        const s = Math.atan2(a.y - cy, a.x - cx), steps = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI * 2) * 32));
        for (let k = 1; k < steps; k++) { const t = s + th * k / steps; out.push([cx + Math.abs(r) * Math.cos(t), cy + Math.abs(r) * Math.sin(t)]); }
      }
    }
  }
  return out;
}
function bspline(cp, deg, knots, w) {
  const n = cp.length; if (n < 2) return cp.map(p => [p.x, p.y]);
  deg = Math.min(deg || 3, n - 1);
  if (!knots || knots.length !== n + deg + 1) { knots = []; for (let i = 0; i < n + deg + 1; i++) knots.push(i <= deg ? 0 : i >= n ? n - deg : i - deg); }
  const lo = knots[deg], hi = knots[n], out = [], steps = Math.min(400, n * 12);
  for (let s = 0; s <= steps; s++) {
    const t = lo + (hi - lo) * s / steps;
    let k = deg; while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = [];
    for (let j = 0; j <= deg; j++) { const p = cp[k - deg + j], ww = w?.[k - deg + j] ?? 1; d.push([p.x * ww, p.y * ww, ww]); }
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const i = k - deg + j, den = knots[i + deg - r + 1] - knots[i], a = den ? (t - knots[i]) / den : 0;
      d[j] = [ (1-a)*d[j-1][0] + a*d[j][0], (1-a)*d[j-1][1] + a*d[j][1], (1-a)*d[j-1][2] + a*d[j][2] ];
    }
    out.push([d[deg][0] / d[deg][2], d[deg][1] / d[deg][2]]);
  }
  return out;
}
export const cleanMtext = s => String(s || '')
  .replace(/\\P/g, '\n').replace(/\\[ACcFfHhQqTtWwp][^;]*;/g, '').replace(/\\[LlOoKk]/g, '')
  .replace(/\\S([^;]*);/g, (m, a) => a.replace(/[\^#]/g, '/')).replace(/[{}]/g, '').replace(/\\~/g, ' ').replace(/\\\\/g, '\\')
  .replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±');

const LW = [0,5,9,13,15,18,20,25,30,35,40,50,53,60,70,80,90,100,106,120,140,158,200,211];
const lwOf = v => v == null ? -1 : v >= 0 && v < LW.length ? LW[v] : v === 29 || v === -1 ? -1 : v === 30 || v === -2 ? -2 : -3;
const TTF = { arial: 'Arial', arialn: 'Arial Narrow', arialbd: 'Arial', gothic: 'Century Gothic', gothicb: 'Century Gothic', calibri: 'Calibri', times: 'Times New Roman', verdana: 'Verdana', tahoma: 'Tahoma', cour: 'Courier New', consola: 'Consolas', segoeui: 'Segoe UI', swiss: 'Arial', isocpeur: 'osifont', isocp: 'osifont' };
export function fontFamily(f) {
  f = String(f || '').trim(); if (!f) return '';
  const base = f.split(/[\\/]/).pop(), m = base.match(/^(.*?)(\.(shx|ttf|otf|ttc))?$/i), name = m[1], ext = (m[3] || '').toLowerCase();
  if (ext === 'shx' || (!ext && /^(txt|simplex|romans|romand|romant|romanc|romans2|complex|italic|isocp\w*|monotxt|scriptc|scripts|greeks|greekc|gothice|gothicg|gdt|amgdt|hztxt|bigfont|syastro|symath|symusic)$/i.test(name))) return 'osifont';
  return TTF[name.toLowerCase()] || name;
}
export function convert(d, onProgress) {
  const LTSCALE = d.header?.LTSCALE || 1;
  const ltypes = new Map();
  for (const t of d.tables?.LTYPE?.entries || []) {
    const pat = (t.pattern || []).map(p => p.elementLength).filter(v => isFinite(v));
    if (pat.length && pat.some(v => v < 0)) { let a = pat.map(Math.abs); if (pat[0] < 0) a = [0, ...a]; if (a.length % 2) a = [...a, ...a]; ltypes.set(String(t.name).toUpperCase(), a); }
  }
  const styles = new Map();
  for (const t of d.tables?.STYLE?.entries || []) styles.set(String(t.name).toUpperCase(), { f: fontFamily(t.extendedFont || t.font), w: t.widthFactor > 0 ? t.widthFactor : 1, o: t.obliqueAngle || 0 });
  const styleOf = n => styles.get(String(n || 'STANDARD').toUpperCase()) || { f: 'osifont', w: 1, o: 0 };
  const layers = [], li = new Map();
  for (const t of d.tables?.LAYER?.entries || []) {
    li.set(t.name, layers.length);
    layers.push({ n: t.name, c: aci(t.colorIndex ?? 7), on: !(t.off || t.frozen || (t.colorIndex ?? 1) < 0), lt: String(t.lineType || 'CONTINUOUS').toUpperCase(), lw: lwOf(t.lineweight) });
  }
  const L = n => { n = n || '0'; if (!li.has(n)) { li.set(n, layers.length); layers.push({ n, c: '#ffffff', on: true, lt: 'CONTINUOUS', lw: -3 }); } return li.get(n); };
  const dimst = new Map();
  for (const t of d.tables?.DIMSTYLE?.entries || []) { const h = (t.DIMTXT || 0) * (t.DIMSCALE || 1); if (h > 0) dimst.set(String(t.name).toUpperCase(), { h, a: (t.DIMASZ || 0) * (t.DIMSCALE || 1) }); }
  const pendingDims = [];
  const blocks = new Map();
  for (const b of d.tables?.BLOCK_RECORD?.entries || []) blocks.set(String(b.name).toUpperCase(), b);
  const ms = blocks.get('*MODEL_SPACE');
  let top = ms?.entities?.length ? ms.entities : (d.entities || []).filter(e => !ms || e.ownerBlockRecordSoftId === ms.handle);
  if (!top.length) top = d.entities || [];
  const prims = [], MAX = 600000, skipped = {};
  const tp = (M, x, y) => [R(M[0]*x + M[2]*y + M[4]), R(M[1]*x + M[3]*y + M[5])];
  const scaleOf = M => Math.sqrt(Math.abs(M[0]*M[3] - M[1]*M[2])) || 1;
  const angOf = M => Math.atan2(M[1], M[0]);

  function ent(e, M, inhL, inhC, depth, inhLt, inhLw) {
    if (!e || e.isVisible === false || prims.length > MAX) return;
    const lname = (e.layer === '0' && inhL != null) ? inhL : (e.layer || '0');
    const l = L(lname);
    const c = (e.colorIndex == null || e.colorIndex === 256) ? layers[l].c : e.colorIndex === 0 ? (inhC || layers[l].c) : aci(e.colorIndex);
    let ltn = String(e.lineType || 'BYLAYER').toUpperCase();
    if (ltn === 'BYLAYER') ltn = layers[l].lt; else if (ltn === 'BYBLOCK') ltn = inhLt || 'CONTINUOUS';
    let lw = lwOf(e.lineweight); if (lw === -1) lw = layers[l].lw; else if (lw === -2) lw = inhLw ?? -3;
    const pat = ltypes.get(ltn), k = (e.lineTypeScale || 1) * LTSCALE * scaleOf(M);
    const dash = pat ? pat.map(v => R(v * k)) : null;
    const poly = (arr, z) => { if (arr.length < 2) return; const p = []; for (const q of arr) p.push(...tp(M, q[0], q[1])); const o = { k: 'P', l, c, p, z: z ? 1 : 0, t: e.type }; if (dash) o.d = dash; if (lw > 25) o.w = lw; prims.push(o); };
    const fill = arr => { const p = []; for (const q of arr) p.push(...tp(M, q[0], q[1])); prims.push({ k: 'F', l, c, p }); };
    const snap = (x, y) => prims.push({ k: 'X', l, p: tp(M, x, y) });
    const text = (s, x, y, h, r, v, a, st, fam) => { s = String(s ?? '').trim(); if (!s || !(h > 0)) return; const [X, Y] = tp(M, x, y); const y0 = st || styleOf(e.styleName); const o = { k: 'T', l, c, x: X, y: Y, h: R(h * scaleOf(M)), r: R((r || 0) + angOf(M)), s, v, a, f: fam || y0.f || 'osifont' }; if (Math.abs((y0.w || 1) - 1) > 1e-3) o.w = R(y0.w); if (y0.o) o.o = R(y0.o); prims.push(o); };
    const mfont = s => { const m = String(s || '').match(/\\([fF])([^|;]+)/); return m ? (m[1] === 'F' ? 'osifont' : (TTF[m[2].trim().toLowerCase()] || m[2].trim())) : null; };
    switch (e.type) {
      case 'LINE': poly([[e.startPoint.x, e.startPoint.y], [e.endPoint.x, e.endPoint.y]]); break;
      case 'LWPOLYLINE': case 'POLYLINE2D': case 'POLYLINE3D': {
        const v = (e.vertices || []).filter(q => q && isFinite(q.x));
        const z = e.type === 'LWPOLYLINE' ? !!(e.flag & 512) : !!(e.flag & 1);
        poly(bulgePts(v, z), z); break;
      }
      case 'CIRCLE': poly(arcPts(e.center.x, e.center.y, e.radius, 0, Math.PI * 2, []), true); snap(e.center.x, e.center.y); break;
      case 'ARC': poly(arcPts(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle, [])); snap(e.center.x, e.center.y); break;
      case 'ELLIPSE': {
        const mx = e.majorAxisEndPoint.x, my = e.majorAxisEndPoint.y, a = Math.hypot(mx, my), b = a * e.axisRatio, ang = Math.atan2(my, mx);
        let t0 = e.startAngle || 0, t1 = e.endAngle ?? Math.PI * 2; while (t1 <= t0) t1 += Math.PI * 2;
        const n = Math.max(8, Math.ceil((t1 - t0) / (Math.PI * 2) * 72)), out = [];
        for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n, x = a * Math.cos(t), y = b * Math.sin(t); out.push([e.center.x + x * Math.cos(ang) - y * Math.sin(ang), e.center.y + x * Math.sin(ang) + y * Math.cos(ang)]); }
        poly(out, Math.abs(t1 - t0 - Math.PI * 2) < 1e-6); snap(e.center.x, e.center.y); break;
      }
      case 'SPLINE': {
        const pts = e.controlPoints?.length > 1 ? bspline(e.controlPoints, e.degree, e.knots, e.weights) : (e.fitPoints || []).map(p => [p.x, p.y]);
        poly(pts, !!(e.flag & 1)); break;
      }
      case 'LEADER': poly((e.vertices || []).map(p => [p.x, p.y])); break;
      case 'SOLID': case 'TRACE': case '3DFACE': {
        const q = [e.corner1, e.corner2, e.corner4 || e.corner3, e.corner3].filter(Boolean).map(p => [p.x, p.y]);
        if (e.type === '3DFACE') poly([e.corner1, e.corner2, e.corner3, e.corner4 || e.corner3].filter(Boolean).map(p => [p.x, p.y]), true);
        else fill([q[0], q[1], q[3], q[2]].filter(Boolean));
        break;
      }
      case 'HATCH': {
        for (const bp of e.boundaryPaths || []) {
          if (bp.vertices) { poly(bulgePts(bp.vertices, true), true); if (e.solidFill === 1) fill(bulgePts(bp.vertices, true)); continue; }
          const ring = [];
          for (const ed of bp.edges || []) {
            if (ed.type === 1) { ring.push([ed.start.x, ed.start.y], [ed.end.x, ed.end.y]); }
            else if (ed.type === 2) { let a0 = ed.startAngle, a1 = ed.endAngle; if (ed.isCCW === false) { const t = -a1; a1 = -a0; a0 = t; const pts = arcPts(ed.center.x, ed.center.y, ed.radius, a0, a1, []).map(([x, y]) => [x, 2 * ed.center.y - y]).reverse(); ring.push(...pts); } else ring.push(...arcPts(ed.center.x, ed.center.y, ed.radius, a0, a1, [])); }
            else if (ed.type === 4 && ed.controlPoints) ring.push(...bspline(ed.controlPoints, ed.degree, ed.knots, ed.weights));
          }
          if (ring.length > 1) { poly(ring, true); if (e.solidFill === 1) fill(ring); }
        }
        break;
      }
      case 'TEXT': case 'ATTRIB': {
        const t = e.type === 'ATTRIB' && typeof e.text === 'object' ? e.text : e;
        const useEnd = (t.halign > 0 || t.valign > 0) && t.endPoint && (t.endPoint.x || t.endPoint.y);
        const p = useEnd ? t.endPoint : t.startPoint;
        const a = t.halign === 1 || t.halign === 4 ? 'c' : t.halign === 2 ? 'r' : 'l';
        const v = t.valign === 3 ? 't' : t.valign === 2 || t.halign === 4 ? 'm' : 'b';
        const st0 = styleOf(t.styleName || e.styleName); const st = { f: st0.f, w: t.xScale > 0 && Math.abs(t.xScale - 1) > 1e-6 ? t.xScale : st0.w, o: t.obliqueAngle || st0.o };
        text(t.text, p.x, p.y, t.textHeight, t.rotation, v, a, st); break;
      }
      case 'MTEXT': {
        const ap = e.attachmentPoint || 1, r = e.direction && (e.direction.x || e.direction.y) ? Math.atan2(e.direction.y, e.direction.x) : (e.rotation || 0);
        text(cleanMtext(e.text), e.insertionPoint.x, e.insertionPoint.y, e.textHeight, r, ap <= 3 ? 't' : ap <= 6 ? 'm' : 'b', ['l','c','r'][(ap - 1) % 3], null, mfont(e.text)); break;
      }
      case 'INSERT': {
        const b = blocks.get(String(e.name).toUpperCase());
        if (b && depth < 10) {
          const bp = b.basePoint || { x: 0, y: 0 };
          const cols = Math.max(1, e.columnCount || 1), rows = Math.max(1, e.rowCount || 1);
          for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
            const base = mul(M, mul(tr(e.insertionPoint.x, e.insertionPoint.y), mul(rot(e.rotation || 0), mul(tr(i * (e.columnSpacing || 0), j * (e.rowSpacing || 0)), mul(sc(e.xScale || 1, e.yScale || 1), tr(-bp.x, -bp.y))))));
            for (const s of b.entities || []) if (s.type !== 'ATTDEF') ent(s, base, lname, c, depth + 1, ltn, lw);
          }
          snap(e.insertionPoint.x, e.insertionPoint.y);
        }
        for (const at of e.attribs || []) ent(at, M, lname, c, depth + 1, ltn, lw);
        break;
      }
      case 'DIMENSION': {
        const b = e.name && blocks.get(String(e.name).toUpperCase());
        if (b?.entities?.length && depth < 10) { for (const s of b.entities) ent(s, M, lname, c, depth + 1, ltn, lw); }
        else if (e.subDefinitionPoint1 && e.subDefinitionPoint2) {
          const a = e.subDefinitionPoint1, b = e.subDefinitionPoint2, dp = e.definitionPoint || b;
          const ty = (e.dimensionType || 0) & 7;
          let ux = b.x - a.x, uy = b.y - a.y;
          if (ty === 0 && e.rotationAngle != null) { ux = Math.cos(e.rotationAngle); uy = Math.sin(e.rotationAngle); }
          const n = Math.hypot(ux, uy);
          if (n > 0 && ty <= 1) {
            ux /= n; uy /= n;
            const proj = p => { const t = (p.x - dp.x) * ux + (p.y - dp.y) * uy; return [dp.x + ux * t, dp.y + uy * t]; };
            const a2 = proj(a), b2 = proj(b);
            poly([[a.x, a.y], a2]); poly([[b.x, b.y], b2]); poly([a2, b2]);
          } else poly([[a.x, a.y], [b.x, b.y]]);
          const st = dimst.get(String(e.styleName || '').toUpperCase());
          const raw = e.text && e.text !== '<>' ? cleanMtext(e.text).replace('<>', String(Math.round((e.measurement || 0) * 100) / 100)) : String(Math.round((e.measurement || 0) * 100) / 100);
          const tp0 = e.textPoint || { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const ang = e.textRotation || (ty <= 1 ? Math.atan2(uy, ux) : 0);
          const at = ang > Math.PI / 2 || ang < -Math.PI / 2 ? ang + Math.PI : ang;
          if (st) text(raw, tp0.x, tp0.y, st.h, at, 'm', 'c', null, mfont(e.text));
          else { const [X, Y] = tp(M, tp0.x, tp0.y); const q = { k: 'T', l, c, x: X, y: Y, h: 0, r: R(at + angOf(M)), s: raw.trim(), v: 'm', a: 'c', f: mfont(e.text) || styleOf(e.styleName).f || 'osifont' }; if (q.s) { prims.push(q); pendingDims.push(q); } }
        }
        break;
      }
      case 'POINT': { const [X, Y] = tp(M, e.position.x, e.position.y); prims.push({ k: 'D', l, c, x: X, y: Y }); prims.push({ k: 'X', l, p: [X, Y] }); break; }
      case 'XLINE': case 'RAY': {
        const [X, Y] = tp(M, e.firstPoint.x, e.firstPoint.y), dx = M[0] * e.unitDirection.x + M[2] * e.unitDirection.y, dy = M[1] * e.unitDirection.x + M[3] * e.unitDirection.y, n = Math.hypot(dx, dy) || 1;
        prims.push({ k: 'I', l, c, x: X, y: Y, dx: R(dx / n * 1e3) / 1e3, dy: R(dy / n * 1e3) / 1e3, ray: e.type === 'RAY' ? 1 : 0 }); break;
      }
      case 'MLINE': {
        const vs = e.vertices || [], nl = e.numberOfLines || vs[0]?.lines?.length || 0;
        for (let k2 = 0; k2 < nl; k2++) {
          const pts = vs.map(v => { const o = (v.lines?.[k2]?.segmentParams?.[0]) || 0; return [v.vertex.x + v.miterDirection.x * o, v.vertex.y + v.miterDirection.y * o]; });
          poly(pts, !!(e.flags & 2));
        }
        break;
      }
      case 'MULTILEADER': {
        for (const sec of e.leaderSections || []) {
          const last = sec.lastLeaderLinePoint;
          for (const ll of sec.leaderLines || []) {
            const v = (ll.vertices || []).map(p => [p.x, p.y]); if (last) v.push([last.x, last.y]);
            poly(v);
            if (v.length > 1) { const [a, b] = v, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, sz = (e.arrowheadSize || 2.5) * (e.contentScale || 1), w = sz / 3;
              fill([a, [a[0] + ux * sz - uy * w, a[1] + uy * sz + ux * w], [a[0] + ux * sz + uy * w, a[1] + uy * sz - ux * w]]); }
          }
          if (last && sec.doglegVector && sec.doglegLength) poly([[last.x, last.y], [last.x + sec.doglegVector.x * sec.doglegLength, last.y + sec.doglegVector.y * sec.doglegLength]]);
        }
        if (e.textContent && e.textAnchor) {
          const ap = e.textAttachmentPoint || 1, r = e.textDirection ? Math.atan2(e.textDirection.y, e.textDirection.x) : (e.textRotation || 0);
          text(cleanMtext(e.textContent), e.textAnchor.x, e.textAnchor.y, e.textHeight || 2.5, r, ap <= 3 ? 't' : ap <= 6 ? 'm' : 'b', ['l','c','r'][(ap - 1) % 3], null, mfont(e.textContent));
        }
        break;
      }
      default: skipped[e.type] = (skipped[e.type] || 0) + 1;
    }
  }
  top.forEach((e, i) => { ent(e, I, null, null, 0); if (onProgress && i % 2000 === 0) onProgress(i / top.length); });
  // límites
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of prims) {
    if (p.k === 'I') continue;
    if (p.k === 'T' || p.k === 'D') { if (isFinite(p.x)) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } continue; }
    for (let i = 0; i < p.p.length; i += 2) { const x = p.p[i], y = p.p[i + 1]; if (!isFinite(x) || !isFinite(y)) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (pendingDims.length) {
    const hs = prims.filter(p => p.k === 'T' && p.h > 0).map(p => p.h).sort((m, n) => m - n);
    const h = hs.length ? hs[Math.floor(hs.length / 2)] : 2.5;
    for (const q of pendingDims) q.h = R(h);
  }
  // vista de ajuste robusta (ignora objetos perdidos muy lejos)
  const xs = [], ys = [], stride = Math.max(1, Math.floor(prims.length / 20000));
  for (let i = 0; i < prims.length; i += stride) { const p = prims[i]; if (p.k === 'I') continue; if (p.k === 'T' || p.k === 'D') { xs.push(p.x); ys.push(p.y); } else { xs.push(p.p[0]); ys.push(p.p[1]); xs.push(p.p[p.p.length - 2]); ys.push(p.p[p.p.length - 1]); } }
  const q = (a, f) => { a = a.filter(isFinite).sort((m, n) => m - n); return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.floor(f * (a.length - 1))))] : 0; };
  const rng = a => { const q1 = q(a, .25), q3 = q(a, .75), w = Math.max(q3 - q1, 1e-6) * 3; const v = a.filter(t => t >= q1 - w && t <= q3 + w); let lo = Infinity, hi = -Infinity; for (const t of v) { if (t < lo) lo = t; if (t > hi) hi = t; } return [lo, hi]; };
  const rx = rng(xs), ry = rng(ys);
  let fit = [rx[0], ry[0], rx[1], ry[1]];
  if (!(fit[2] > fit[0]) || !(fit[3] > fit[1])) fit = [x0, y0, x1, y1];
  const used = new Set(prims.map(p => p.l));
  return { layers: layers.map((y, i) => ({ ...y, used: used.has(i) })), prims, bounds: isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, 1000, 1000], fit: isFinite(x0) ? fit : [0, 0, 1000, 1000], skipped, truncated: prims.length > MAX };
}
