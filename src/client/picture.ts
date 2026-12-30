import type { Scene } from '../core/share';
import { drawFace, handOf } from './look';

const WIDTH = 1080;
const EDGE = 60;
/** 내보내는 그림은 화면 설정과 상관없이 늘 밝은 색이다 */
const COLOR = { desk: '#f4b93a', flap: '#eaa91f', paper: '#ffffff', a: '#ffd3da', b: '#cfe4f7', ink: '#17150f', soft: '#55503f', pen: '#1b3fd0', shade: '#17150f33' };
const LOUD = "'Black Han Sans', sans-serif";
const FORM = "'Song Myung', serif";
const BODY = "'IBM Plex Sans KR', sans-serif";

/** 띄어쓰기에서 줄을 바꾼다. 한 낱말이 한 줄보다 길 때만 낱말 안에서 자른다. */
export function wrap(measure: (text: string) => number, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= width) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    while (measure(line) > width && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && measure(line.slice(0, cut)) > width) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function portrait(id: string): Promise<HTMLImageElement> {
  const { body, head, eyes, mouth, top } = drawFace(id);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 120" width="270" height="360" color="${COLOR.pen}"><rect width="90" height="120" fill="#fff"/><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${body}<path fill="#fff" d="${head}"/>${eyes}${mouth}${top}</g></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  return image;
}

/** 글꼴은 쓰는 글자만큼 나뉘어 있어서, 그릴 글을 알려 주고 받아 온다. 못 받으면 기본 글꼴로 그린다. */
async function loadFonts(scene: Scene): Promise<void> {
  const all = [scene.title, scene.origin, ...scene.foot, ...scene.slips.flatMap((s) => [s.name, s.label, ...s.notes]), 'PERSONA CLASH 대회 사무국「」'].join('');
  const wanted: [string, string][] = [...[LOUD, FORM, BODY].map((f): [string, string] => [`40px ${f}`, all]), ...scene.slips.map((s): [string, string] => [`40px ${handOf(s.id).family}`, s.hand])];
  await Promise.race([Promise.allSettled(wanted.map(([font, text]) => document.fonts.load(font, text))), new Promise((done) => setTimeout(done, 4000))]);
}

/** 장면을 그림 한 장으로 그린다 */
export async function drawScene(scene: Scene): Promise<HTMLCanvasElement> {
  await loadFonts(scene);
  const faces = await Promise.all(scene.slips.map((s) => portrait(s.id)));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const fit = (font: string, text: string, width: number) => {
    ctx.font = font;
    return wrap((t) => ctx.measureText(t).width, text, width);
  };
  type Line = { text: string; font: string; color: string; height: number };
  const lines = (font: string, color: string, height: number, text: string, width: number): Line[] => fit(font, text, width).map((t) => ({ text: t, font, color, height }));
  const total = (list: Line[]) => list.reduce((sum, l) => sum + l.height, 0);
  const paint = (list: Line[], x: number, y: number) => {
    let at = y;
    ctx.textBaseline = 'middle';
    for (const l of list) {
      ctx.font = l.font;
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, x, at + l.height / 2);
      at += l.height;
    }
  };

  const inner = WIDTH - EDGE * 2;
  const title = lines(`64px ${LOUD}`, COLOR.ink, 78, scene.title, inner);
  const slips = scene.slips.map((s) => {
    const { family, scale } = handOf(s.id);
    const width = s.lead ? inner : inner - 130;
    const size = (s.lead ? 44 : 31) * scale;
    const text = width - 72;
    const face = s.lead ? 96 : 66;
    const name = lines(`${s.lead ? 38 : 30}px ${LOUD}`, COLOR.ink, s.lead ? 46 : 36, s.name, text - face - 20);
    const label = lines(`${s.lead ? 32 : 27}px ${FORM}`, COLOR.ink, s.lead ? 42 : 34, `「${s.label}」`, text - face - 20);
    const hand = lines(`${size}px ${family}, sans-serif`, COLOR.pen, size * 1.24, s.hand, text);
    const notes = s.notes.flatMap((n) => lines(`${s.lead ? 31 : 26}px ${FORM}`, COLOR.soft, s.lead ? 46 : 38, n, text));
    const top = Math.max((face * 4) / 3, total(name) + total(label));
    return { ...s, width, face, name, label, hand, notes, top, height: 32 + top + 22 + total(hand) + 18 + total(notes) + 30 };
  });
  const foot = [...scene.foot.flatMap((f) => lines(`28px ${BODY}`, COLOR.ink, 42, f, inner)), ...lines(`24px ${BODY}`, COLOR.soft, 40, scene.origin, inner)];

  const gap = 34;
  const used = EDGE + 56 + 26 + total(title) + 40 + slips.reduce((sum, s) => sum + s.height + gap, 0) + 6 + total(foot) + EDGE;
  const height = Math.max(WIDTH, Math.ceil(used));
  canvas.width = WIDTH;
  canvas.height = height;

  ctx.fillStyle = COLOR.desk;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.fillStyle = COLOR.flap;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(WIDTH, 0);
  ctx.lineTo(WIDTH, 90);
  ctx.lineTo(WIDTH / 2, 420);
  ctx.lineTo(0, 90);
  ctx.fill();

  let y = EDGE + (height - Math.ceil(used)) / 2;
  paint([{ text: 'PERSONA CLASH', font: `36px ${LOUD}`, color: COLOR.ink, height: 56 }], EDGE, y);
  ctx.font = `36px ${LOUD}`;
  const brand = ctx.measureText('PERSONA CLASH').width;
  paint([{ text: '대회 사무국', font: `30px ${FORM}`, color: COLOR.ink, height: 56 }], EDGE + brand + 16, y);
  y += 56 + 26;
  paint(title, EDGE, y);
  y += total(title) + 40;

  slips.forEach((s, i) => {
    const x = s.side === 'b' ? WIDTH - EDGE - s.width : EDGE;
    ctx.save();
    ctx.translate(x + s.width / 2, y + s.height / 2);
    ctx.rotate(((s.side === 'b' ? 0.5 : -0.5) * Math.PI) / 180);
    ctx.translate(-s.width / 2, -s.height / 2);
    ctx.fillStyle = COLOR.shade;
    ctx.fillRect(9, 11, s.width, s.height);
    ctx.fillStyle = COLOR[s.side];
    ctx.fillRect(0, 0, s.width, s.height);
    ctx.strokeStyle = COLOR.ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, s.width, s.height);
    const faceHeight = (s.face * 4) / 3;
    ctx.drawImage(faces[i]!, 36, 32, s.face, faceHeight);
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 32, s.face, faceHeight);
    const beside = 36 + s.face + 20;
    const start = 32 + (s.top - total(s.name) - total(s.label)) / 2;
    paint(s.name, beside, start);
    // 여는 낫표의 빈 왼쪽만큼 당겨 이름과 줄을 맞춘다
    paint(s.label, beside - 12, start + total(s.name));
    paint(s.hand, 36, 32 + s.top + 22);
    paint(s.notes, 36, 32 + s.top + 22 + total(s.hand) + 18);
    ctx.restore();
    y += s.height + gap;
  });
  paint(foot, EDGE, y + 6);
  return canvas;
}

export const toBlob = (canvas: HTMLCanvasElement): Promise<Blob> => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('그림을 만들지 못했습니다.'))), 'image/png'));
