import os from "node:os";
import path from "node:path";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile, rename } from "node:fs/promises";
import type { Project, Scene } from "@prisma/client";
import { runFfmpeg } from "./ffmpeg";
import { probeDuration } from "./media";
import { MUSIC_DIR, projectDir } from "./paths";
import { isSubtitlePosition, type SubtitlePosition } from "./format";
import type { Settings } from "./settings";

const FPS = 30;
/** Длительность перехода между сценами, сек. */
const XFADE = 0.5;
/** Сколько сцен склеивать за один проход ffmpeg. */
const GROUP = 10;
/** Максимальный зум Ken Burns. */
const ZOOM = 0.08;
/** Во сколько раз можно замедлить клип, чтобы он дотянулся до конца сцены. Дальше держим последний кадр. */
const MAX_SLOWDOWN = 1.5;
/** Сколько сцен рендерить одновременно. */
const PARALLEL = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));

/** Отступы субтитров в Shorts, px: сверху, снизу и справа кадр закрывают название и кнопки YouTube. */
const SHORTS_BOTTOM = 500;
const SHORTS_TOP = 300;
const SHORTS_SIDE = 190;

const MUSIC_EXT = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg"]);

export async function listMusic() {
  try {
    return (await readdir(MUSIC_DIR)).filter((f) => MUSIC_EXT.has(path.extname(f).toLowerCase())).sort();
  } catch {
    return [];
  }
}

async function pickMusic(setting: string) {
  if (setting === "none") return null;
  const files = await listMusic();
  if (!files.length) return null;
  if (setting !== "auto" && files.includes(setting)) return path.join(MUSIC_DIR, setting);
  return path.join(MUSIC_DIR, files[Math.floor(Math.random() * files.length)]);
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Строка xfade-цепочки: inputs — метки входов, durations — «чистые» длительности (без хвоста перехода). */
function xfadeChain(labels: string[], durations: number[], out: string) {
  if (labels.length === 1) return `${labels[0]}null${out}`;
  const parts: string[] = [];
  let prev = labels[0];
  let offset = 0;
  for (let k = 1; k < labels.length; k++) {
    offset += durations[k - 1];
    const o = k === labels.length - 1 ? out : `[x${k}]`;
    parts.push(`${prev}${labels[k]}xfade=transition=fade:duration=${XFADE}:offset=${r3(offset)}${o}`);
    prev = o;
  }
  return parts.join(";");
}

function assTime(t: number) {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

function assText(t: string) {
  return t.replace(/[{}]/g, "").replace(/\\/g, "").replace(/\s+/g, " ").trim();
}

const ABBREVIATION = /^(?:mr|mrs|ms|dr|st|vs|prof|sgt|capt|lt|\p{L})\.$/iu;

/** Конец предложения: точка перед строчной буквой, инициалы и сокращения вроде «Dr.» не считаются. */
function endsSentence(word: string, next: string) {
  const bare = word.replace(/["'»”’)\]]+$/, "");
  if (!/[.!?…]$/.test(bare) || ABBREVIATION.test(bare)) return false;
  return !/^["'«“‘(\[]*\p{Ll}/u.test(next);
}

/** Делит текст на фразы до maxWords слов. Фраза не переходит в следующее предложение, длинные предложения делятся поровну. */
export function splitCaptions(text: string, maxWords: number) {
  const words = assText(text).split(" ").filter(Boolean);
  const out: { text: string; last: boolean }[] = [];
  let sentence: string[] = [];
  words.forEach((word, i) => {
    sentence.push(word);
    if (i < words.length - 1 && !endsSentence(word, words[i + 1])) return;
    const parts = Math.ceil(sentence.length / maxWords);
    for (let p = 0; p < parts; p++) {
      const from = Math.round((p * sentence.length) / parts);
      const to = Math.round(((p + 1) * sentence.length) / parts);
      out.push({ text: sentence.slice(from, to).join(" "), last: p === parts - 1 });
    }
    sentence = [];
  });
  return out;
}

/** Пауза диктора в конце предложения, в «буквах». */
const PAUSE_CHARS = 5;

/** Субтитры ASS: короткие фразы, время делится пропорционально длине текста. */
export function buildAss(scenes: { text: string; start: number; speech: number; position: SubtitlePosition }[], w: number, h: number, shorts: boolean) {
  const size = shorts ? 84 : 56;
  const style = (name: string, align: number, marginH: number, marginV: number) =>
    `Style: ${name},Arial,${size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,${shorts ? 6 : 4},2,${align},${marginH},${marginH},${marginV},1`;
  const styles = shorts
    ? [style("low", 2, SHORTS_SIDE, SHORTS_BOTTOM), style("top", 8, SHORTS_SIDE, SHORTS_TOP), style("center", 5, 80, 0)]
    : [style("low", 2, 80, 70)];
  const maxWords = shorts ? 4 : 9;
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${styles.join("\n")}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const lines: string[] = [];
  for (const sc of scenes) {
    const chunks = splitCaptions(sc.text, maxWords);
    if (!chunks.length || sc.speech <= 0) continue;
    const weight = (c: { text: string; last: boolean }) => c.text.length + (c.last ? PAUSE_CHARS : 0);
    const totalWeight = chunks.reduce((s, c) => s + weight(c), 0);
    let t = sc.start;
    for (const c of chunks) {
      const d = (sc.speech * weight(c)) / totalWeight;
      const text = shorts ? c.text.toUpperCase() : c.text;
      lines.push(`Dialogue: 0,${assTime(t)},${assTime(t + d)},${shorts ? sc.position : "low"},,0,0,0,,${text}`);
      t += d;
    }
  }
  return header + lines.join("\n") + "\n";
}

export type RenderProgress = (fraction: number) => Promise<void> | void;

/** Собирает final.mp4 проекта. Возвращает путь к файлу. */
export async function renderProject(project: Project, scenes: Scene[], settings: Settings, onProgress: RenderProgress) {
  if (!scenes.length) throw new Error("В проекте нет сцен");
  const shorts = project.format === "shorts";
  const [W, H] = shorts ? [1080, 1920] : [1920, 1080];
  const dir = projectDir(project.id);
  const tmp = path.join(dir, "render_tmp");
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });

  const n = scenes.length;
  const durs = scenes.map((s) => Math.max(1, s.seconds));
  const total = durs.reduce((a, b) => a + b, 0);
  const report = async (f: number) => onProgress(Math.min(0.99, f));

  // Веса этапов прогресса
  const W_CLIPS = 0.6;
  const W_GROUPS = 0.15;
  const W_FINAL = 0.25;

  // 1. Клип и аудио для каждой сцены (zoompan однопоточный, поэтому сцены рендерятся параллельно)
  const sceneProgress = new Array<number>(n).fill(0);
  const bump = (i: number, f: number) => {
    sceneProgress[i] = f;
    void report((W_CLIPS * sceneProgress.reduce((a, b) => a + b, 0)) / n);
  };
  const renderScene = async (i: number) => {
    const s = scenes[i];
    const d = durs[i];
    const len = d + (i < n - 1 ? XFADE : 0);
    const frames = Math.round(len * FPS);
    const img = s.imagePath ? path.join(dir, s.imagePath) : null;
    const zoomIn = i % 2 === 0;
    const z = zoomIn ? `1+${ZOOM}*on/${frames}` : `${1 + ZOOM}-${ZOOM}*on/${frames}`;
    const clip = path.join(tmp, `clip_${i}.mp4`);
    const moving = s.videoPath ? path.join(dir, s.videoPath) : null;
    const movingLen = moving && existsSync(moving) ? await probeDuration(moving) : null;
    if (moving && movingLen) {
      const slow = Math.min(MAX_SLOWDOWN, Math.max(1, len / movingLen));
      await runFfmpeg(
        [
          "-i", moving,
          "-vf",
          `setpts=${r3(slow)}*(PTS-STARTPTS),scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},setsar=1,` +
            `fps=${FPS},tpad=stop_mode=clone:stop_duration=${r3(len)},format=yuv420p`,
          "-frames:v", String(frames), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-threads", "2", clip,
        ],
        { duration: len, onProgress: (f) => bump(i, f * 0.9) },
      );
    } else if (img && existsSync(img)) {
      await runFfmpeg(
        [
          "-loop", "1", "-framerate", String(FPS), "-t", String(r3(len)), "-i", img,
          "-vf",
          `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},` +
            `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},format=yuv420p`,
          "-frames:v", String(frames), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-threads", "2", clip,
        ],
        { duration: len, onProgress: (f) => bump(i, f * 0.9) },
      );
    } else {
      await runFfmpeg([
        "-f", "lavfi", "-i", `color=c=black:s=${W}x${H}:r=${FPS}`, "-t", String(r3(len)),
        "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", clip,
      ]);
    }
    const wav = path.join(tmp, `a_${i}.wav`);
    const audio = s.audioPath ? path.join(dir, s.audioPath) : null;
    if (audio && existsSync(audio)) {
      await runFfmpeg(["-i", audio, "-af", `apad,atrim=0:${r3(d)}`, "-ar", "44100", "-ac", "2", wav]);
    } else {
      await runFfmpeg(["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", String(r3(d)), wav]);
    }
    bump(i, 1);
  };
  const workers = Math.max(1, Math.min(PARALLEL, n));
  let next = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < n) await renderScene(next++);
    }),
  );

  // 2. Дорожка голоса
  await writeFile(path.join(tmp, "audio.txt"), scenes.map((_, i) => `file 'a_${i}.wav'`).join("\n"));
  await runFfmpeg(["-f", "concat", "-safe", "0", "-i", "audio.txt", "-c", "copy", "voice.wav"], { cwd: tmp });

  // 3. Группы сцен с переходами
  const groups: { file: string; dur: number }[] = [];
  for (let g = 0; g * GROUP < n; g++) {
    const idx = Array.from({ length: Math.min(GROUP, n - g * GROUP) }, (_, k) => g * GROUP + k);
    const gd = idx.reduce((sum, i) => sum + durs[i], 0);
    const file = `group_${g}.mp4`;
    if (idx.length === 1) {
      await rename(path.join(tmp, `clip_${idx[0]}.mp4`), path.join(tmp, file));
    } else {
      const inputs = idx.flatMap((i) => ["-i", `clip_${i}.mp4`]);
      const pre = idx.map((_, k) => `[${k}:v]settb=AVTB,fps=${FPS}[v${k}]`).join(";");
      const chain = xfadeChain(idx.map((_, k) => `[v${k}]`), idx.map((i) => durs[i]), "[out]");
      const glen = gd + (idx[idx.length - 1] < n - 1 ? XFADE : 0);
      await runFfmpeg(
        [...inputs, "-filter_complex", `${pre};${chain}`, "-map", "[out]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", file],
        {
          cwd: tmp,
          duration: glen,
          onProgress: (f) => void report(W_CLIPS + W_GROUPS * ((g + f) / Math.ceil(n / GROUP))),
        },
      );
    }
    groups.push({ file, dur: gd });
  }

  // 4. Финальная сборка: группы + субтитры + голос + музыка
  const subsOn = settings.subtitles === "on" || (settings.subtitles === "auto" && shorts);
  if (subsOn) {
    const fallback = isSubtitlePosition(settings.subtitlePosition) ? settings.subtitlePosition : "low";
    const timed = scenes.map((s, i) => ({
      position: isSubtitlePosition(s.subtitlePosition) ? s.subtitlePosition : fallback,
      text: s.text,
      start: durs.slice(0, i).reduce((a, b) => a + b, 0),
      speech: Math.min(durs[i], s.audioSeconds ?? durs[i]),
    }));
    await writeFile(path.join(tmp, "subs.ass"), buildAss(timed, W, H, shorts));
  }
  const music = await pickMusic(settings.renderMusic);
  const vol = Math.min(1, Math.max(0, Number(settings.musicVolume) || 0.25));

  const args: string[] = groups.flatMap((g) => ["-i", g.file]);
  const voiceIdx = groups.length;
  args.push("-i", "voice.wav");
  if (music) args.push("-stream_loop", "-1", "-i", music);

  const vpre = groups.map((_, k) => `[${k}:v]settb=AVTB,fps=${FPS}[g${k}]`).join(";");
  const vchain = xfadeChain(groups.map((_, k) => `[g${k}]`), groups.map((g) => g.dur), subsOn ? "[vx]" : "[v]");
  const filters = [vpre, vchain];
  if (subsOn) filters.push(`[vx]subtitles=subs.ass[v]`);
  const fadeStart = r3(Math.max(0, total - 2));
  if (music) {
    filters.push(
      `[${voiceIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,asplit=2[voice][key]`,
      `[${voiceIdx + 1}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${vol}[m]`,
      `[m][key]sidechaincompress=threshold=0.02:ratio=12:attack=20:release=400[duck]`,
      `[voice][duck]amix=inputs=2:duration=first:normalize=0,afade=t=out:st=${fadeStart}:d=2[a]`,
    );
  } else {
    filters.push(`[${voiceIdx}:a]anull[a]`);
  }

  const outTmp = path.join(tmp, "final.mp4");
  await runFfmpeg(
    [
      ...args,
      "-filter_complex", filters.join(";"),
      "-map", "[v]", "-map", "[a]",
      "-t", String(r3(total)),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
      outTmp,
    ],
    { cwd: tmp, duration: total, onProgress: (f) => void report(W_CLIPS + W_GROUPS + W_FINAL * f) },
  );

  const finalPath = path.join(dir, "final.mp4");
  await rm(finalPath, { force: true });
  await rename(outTmp, finalPath);
  await rm(tmp, { recursive: true, force: true });
  return { file: finalPath, seconds: total, music: music ? path.basename(music) : null, subtitles: subsOn };
}
