#!/usr/bin/env node
/**
 * Obsidian 볼트 → Astro 블로그 동기화
 * =================================
 * 비공개 볼트(DUChae/Obsidian)에서 "공개해도 되는 글"만 골라
 * 이 블로그의 src/content/blog/ 로 옮깁니다.
 *
 * 지켜야 할 규칙 (코드가 강제합니다)
 *  1. `개인/Tech/` 아래의 `.md` 파일만 본다. 다른 폴더는 열지도 않는다.
 *  2. frontmatter 에 `publish: true` 가 **정확히** 있을 때만 옮긴다.
 *     값이 없거나, "true" 문자열이 아니라 boolean true 여야 한다.
 *  3. 옮길 수 있는 위치는 src/content/blog/ (카테고리 하위 폴더 포함), src/content/translations/en/,
 *     public/images/vault/* 뿐이다.
 *     영어판은 원문 노트 옆의 `<노트>.en.md` 이고, 원문이 publish: true 일 때만 옮긴다.
 *     경로가 이 밖으로 벗어나면 즉시 중단한다.
 *  4. 지우는 것은 이전에 이 스크립트가 만든 파일(manifest 기록 + source: obsidian)뿐이다.
 *     손으로 쓴 글은 절대 건드리지 않는다.
 *  5. 내용이 같은 파일은 다시 쓰지 않는다. 글은 완성된 문자열을, 이미지는 바이트를 비교한다.
 *     바뀐 것이 0건이면 .sync-manifest.json(syncedAt)도 다시 쓰지 않는다.
 *     그래야 볼트를 다시 훑기만 한 실행에서 Git diff 가 생기지 않는다.
 *
 * 사용법
 *   OBSIDIAN_TOKEN=ghp_xxx node scripts/sync-from-obsidian.mjs
 *   node scripts/sync-from-obsidian.mjs --vault-dir ~/Obsidian      # 로컬 볼트로 시험
 *   node scripts/sync-from-obsidian.mjs --vault-dir ./vault --dry-run
 *
 * 환경 변수
 *   OBSIDIAN_TOKEN  볼트를 읽을 수 있는 토큰 (Contents: Read). Actions 에서는 secret.
 *   OBSIDIAN_REPO   기본값 DUChae/Obsidian
 *   OBSIDIAN_REF    기본값 main
 */

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.join(REPO_ROOT, 'src', 'content', 'blog');
const IMAGE_DIR = path.join(REPO_ROOT, 'public', 'images', 'vault');
const TRANSLATION_DIR = path.join(REPO_ROOT, 'src', 'content', 'translations', 'en');
/** 원문 노트 옆에 두는 영어판 노트의 접미사 */
const EN_SUFFIX = '.en.md';
const MANIFEST_PATH = path.join(REPO_ROOT, '.sync-manifest.json');

/** 이 폴더 아래만 읽습니다. 바꾸지 마세요. */
const VAULT_SCOPE = '개인/Tech';
const FLAG_KEY = 'publish';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif', '.bmp']);
const MEDIA_EXT = new Set(['.mp3', '.mp4', '.webm', '.m4a', '.wav', '.mov', '.pdf']);
const IGNORED_DIRS = new Set(['.git', '.obsidian', '.trash', '.github', 'node_modules']);

const TYPE_LABELS = {
  note: '노트',
  info: '참고',
  tip: '팁',
  hint: '팁',
  important: '중요',
  warning: '주의',
  caution: '주의',
  danger: '위험',
  error: '오류',
  bug: '버그',
  example: '예시',
  quote: '인용',
  cite: '인용',
  todo: '할 일',
  success: '완료',
  question: '질문',
  summary: '요약',
  abstract: '요약',
  failure: '실패',
};

/** 실수로 비밀값이 공개되는 것을 막기 위한 경고 (차단하지는 않음) */
const SECRET_PATTERNS = [
  { re: /\bgh[pousr]_[A-Za-z0-9]{20,}/, label: 'GitHub 토큰' },
  { re: /\bsk-[A-Za-z0-9]{20,}/, label: 'OpenAI 스타일 키' },
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: 'AWS 액세스 키' },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/, label: 'Slack 토큰' },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, label: '개인 키' },
  { re: /(비밀번호|password|패스워드)\s*[:=]\s*\S{4,}/i, label: '비밀번호로 보이는 문자열' },
];

// ── 인자 · 환경 변수 ────────────────────────────────────────
const argv = process.argv.slice(2);
const hasFlag = (name) => argv.includes(`--${name}`);
const argValue = (name, fallback) => {
  const withEq = argv.find((a) => a.startsWith(`--${name}=`));
  if (withEq) return withEq.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  if (index >= 0 && argv[index + 1] && !argv[index + 1].startsWith('--')) return argv[index + 1];
  return fallback;
};

const DRY_RUN = hasFlag('dry-run');
const NO_PRUNE = hasFlag('no-prune');
const LOCAL_VAULT = argValue('vault-dir', '');
const REF = argValue('ref', process.env.OBSIDIAN_REF || 'main');
const REPO = argValue('repo', process.env.OBSIDIAN_REPO || 'DUChae/Obsidian');
const TOKEN = process.env.OBSIDIAN_TOKEN || '';

const log = (...args) => console.log(...args);
const warn = (...args) => console.warn(...args);

// ── 유틸 ────────────────────────────────────────────────────
function slugify(name) {
  return String(name)
    .normalize('NFC')
    .replace(/\.md$/i, '')
    .replace(/[\s_]+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 80) || 'untitled';
}

function shortHash(input) {
  return createHash('sha1').update(String(input)).digest('hex').slice(0, 8);
}

/** 파일이 없으면 null. 읽기 실패도 null 로 보고 '없는 파일' 처럼 다룹니다. */
async function readTextIfExists(absPath) {
  try {
    return await fsp.readFile(absPath, 'utf8');
  } catch {
    return null;
  }
}

/** 두 파일의 바이트가 완전히 같은지. 없거나 크기가 다르면 false. */
async function sameBytes(source, target) {
  try {
    const [sourceStat, targetStat] = await Promise.all([fsp.stat(source), fsp.stat(target)]);
    if (!targetStat.isFile() || sourceStat.size !== targetStat.size) return false;
    const [sourceData, targetData] = await Promise.all([fsp.readFile(source), fsp.readFile(target)]);
    return sourceData.equals(targetData);
  } catch {
    return false;
  }
}

function sameList(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * 카테고리 이름을 하위 폴더 이름으로 바꿉니다.
 * 글은 `src/content/blog/<카테고리>/<slug>.md` 로 저장되므로, 폴더를 벗어나는 문자가
 * 들어오지 않게 다듬고, 비어 있으면 `미분류/` 로 보냅니다.
 */
function categoryFolder(value) {
  const name = String(value ?? '')
    .replace(/[\\/]/g, '-')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 60);
  return name || '미분류';
}

function yamlString(value) {
  return JSON.stringify(String(value));
}

function yamlDate(date) {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value).replace(/\./g, '-'));
  return Number.isNaN(date.getTime()) ? null : date;
}

function firstLine(text, max = 190) {
  const plain = String(text)
    .replace(/!\[\[[^\]]*\]\]/g, ' ')
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_>#]+/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= max) return plain;
  return `${plain.slice(0, max - 1).trimEnd()}…`;
}

// ── frontmatter (필요한 만큼만 읽는 YAML) ────────────────────
function splitFrontmatter(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) return { data: {}, body: text, hadFrontmatter: false };
  return { data: parseYaml(match[1]), body: text.slice(match[0].length), hadFrontmatter: true };
}

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length > 1) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length > 1)
  ) {
    const inner = trimmed.slice(1, -1);
    return trimmed.startsWith('"')
      ? inner.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\')
      : inner.replace(/''/g, "'");
  }
  if (trimmed === 'true' || trimmed === 'True') return true;
  if (trimmed === 'false' || trimmed === 'False') return false;
  if (trimmed === 'null' || trimmed === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

/** 지원: key: value / key: (목록) / key: [a, b] / key: | 블록 / 중첩은 한 단계만 */
function parseYaml(source) {
  const data = {};
  const lines = source.split('\n');
  let currentKey = null;
  let listMode = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;

    const top = line.match(/^([A-Za-z0-9_\-]+)\s*:\s*(.*)$/);
    if (top && !/^\s/.test(line)) {
      const key = top[1];
      const rawValue = top[2].trim();
      currentKey = key;
      listMode = false;

      if (rawValue === '' || rawValue === '|' || rawValue === '>' || rawValue === '|-') {
        // 다음 줄이 들여쓰기 목록이면 배열, 블록 스칼라면 문자열
        const collected = [];
        let j = i + 1;
        let blockText = [];
        const isBlock = rawValue === '|' || rawValue === '>' || rawValue === '|-';
        while (j < lines.length) {
          const next = lines[j];
          if (!next.trim()) {
            if (isBlock) blockText.push('');
            j += 1;
            continue;
          }
          if (!/^\s/.test(next)) break;
          if (isBlock) blockText.push(next.replace(/^\s{1,4}/, ''));
          else collected.push(next.trim());
          j += 1;
        }
        if (isBlock) {
          data[key] = blockText.join('\n').trim();
        } else if (collected.length > 0 && collected.every((c) => c.startsWith('-'))) {
          data[key] = collected.map((c) => unquote(c.replace(/^-\s*/, '')));
          listMode = true;
        } else {
          data[key] = '';
        }
        i = j - 1;
        continue;
      }

      if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
        const inner = rawValue.slice(1, -1).trim();
        data[key] = inner
          ? inner.split(',').map((v) => unquote(v))
          : [];
        continue;
      }

      data[key] = unquote(rawValue);
      continue;
    }

    const item = line.match(/^\s*-\s*(.*)$/);
    if (item && currentKey) {
      const value = unquote(item[1]);
      if (!Array.isArray(data[currentKey])) {
        data[currentKey] = listMode || data[currentKey] === '' ? [] : [];
      }
      data[currentKey].push(value);
      listMode = true;
      continue;
    }
  }

  // 키를 소문자로도 볼 수 있게 (Obsidian 노트마다 대소문자가 다름)
  const normalized = {};
  for (const [key, value] of Object.entries(data)) normalized[key.toLowerCase()] = value;
  return normalized;
}

function isTrue(value) {
  return value === true || value === 'true' || value === 'True' || value === 'yes';
}

function firstString(value) {
  if (Array.isArray(value)) return String(value[0] ?? '').trim();
  return String(value ?? '').trim();
}

function normalizeTags(value) {
  if (!value) return [];
  const list = Array.isArray(value) ? value : String(value).split(/[,;]/);
  const tags = list
    .map((tag) => String(tag).trim().replace(/^#/, ''))
    .filter((tag) => tag.length > 0 && tag.length <= 40);
  return [...new Set(tags)];
}

// ── 볼트 읽기 ───────────────────────────────────────────────
async function walk(dir, out = []) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    if (entry.name.startsWith('.')) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue; // 링크를 따라 다른 폴더로 나가지 않습니다.
    if (entry.isDirectory()) await walk(abs, out);
    else out.push(abs);
  }
  return out;
}

function gitLastCommitDate(vaultDir, relPath) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', relPath], {
      cwd: vaultDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out ? toDate(out) : null;
  } catch {
    return null;
  }
}

// ── Obsidian 문법 → 표준 마크다운 ───────────────────────────
function makeConverter(context) {
  const { publishedByPath, publishedByName, resolveAttachment, noteDir } = context;

  const tokens = [];
  const stash = (text) => {
    const token = `\uE000${tokens.length}\uE001`;
    tokens.push(text);
    return token;
  };
  const restore = (text) =>
    text.replace(/\uE000(\d+)\uE001/g, (_, index) => tokens[Number(index)] ?? '');

  const findNoteSlug = (target) => {
    const clean = target.trim().replace(/\.md$/i, '');
    const direct = publishedByPath.get(clean) ?? publishedByPath.get(path.posix.join(VAULT_SCOPE, clean));
    if (direct) return direct;
    const base = clean.split('/').pop() ?? clean;
    return publishedByName.get(base) ?? null;
  };

  const convertText = (chunk) => {
    let text = chunk;

    // 1) 인라인 코드는 건드리지 않습니다.
    text = text.replace(/(`+)([^`\n]*?)\1/g, (match) => stash(match));

    // 2) Obsidian 주석 %%...%% 는 버립니다.
    text = text.replace(/%%[\s\S]*?%%/g, '');

    // 3) 콜아웃  > [!warning] 제목
    text = text.replace(/^(\s*)>\s*\[!([A-Za-z-]+)\][+-]?\s*(.*)$/gm, (_, indent, type, title) => {
      const key = String(type).toLowerCase();
      const label = title.trim() || TYPE_LABELS[key] || type;
      return `${indent}> **${label}**`;
    });

    // 4) 이미지·파일 임베드  ![[파일.png|300]]
    text = text.replace(/!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (match, target, alias) => {
      const name = path.posix.basename(target.trim());
      const ext = path.posix.extname(name).toLowerCase();
      const rawAlias = (alias ?? '').trim();
      const alt = rawAlias && !/^\d+$/.test(rawAlias) && !rawAlias.includes('.') ? rawAlias : name.replace(/\.[^.]+$/, '');
      const width = /^\d+$/.test(rawAlias) ? Number(rawAlias) : 0;

      if (IMAGE_EXT.has(ext)) {
        const resolved = resolveAttachment(name);
        if (!resolved) {
          warn(`   · 이미지 없음: ${name} (임베드를 지웠습니다)`);
          return '';
        }
        const widthAttr = width ? ` width="${width}"` : '';
        return stash(`<img src="${resolved}" alt="${alt.replace(/"/g, '&quot;')}"${widthAttr} loading="lazy" />`);
      }

      if (MEDIA_EXT.has(ext)) {
        const resolved = resolveAttachment(name);
        return resolved ? stash(`[${alt}](/images/vault/${path.posix.basename(resolved)})`) : '';
      }

      // 노트 임베드 (![[다른 노트]])
      const slug = findNoteSlug(target);
      if (slug) return stash(`[${alt}](/blog/${slug}/)`);
      return stash(`_(${alt} — 공개하지 않은 노트라 본문을 넣지 않았습니다)_`);
    });

    // 5) 위키링크 [[경로|표시]] , [[노트#제목]]
    text = text.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_, target, alias) => {
      const withoutHeading = String(target).split('#')[0].trim();
      const heading = String(target).includes('#') ? String(target).split('#').slice(1).join('#').trim() : '';
      const label = (alias ?? '').trim() || withoutHeading.split('/').pop() || heading || '노트';
      if (!withoutHeading) return stash(label);
      const slug = findNoteSlug(withoutHeading);
      if (slug) return stash(`[${label}](/blog/${slug}/)`);
      return stash(label); // 공개하지 않은 노트는 이름만 남깁니다 (깨진 링크 방지)
    });

    // 6) 볼트 내부 상대 링크 (../노트.md, image/x.png)
    text = text.replace(/(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (match, bang, label, href) => {
      if (/^[a-z]+:/i.test(href) || href.startsWith('#') || href.startsWith('/')) return match;
      const decoded = decodeURI(href.split('#')[0]);
      const ext = path.posix.extname(decoded).toLowerCase();
      const abs = path.posix.normalize(path.posix.join(noteDir, decoded));

      if (IMAGE_EXT.has(ext)) {
        const resolved = resolveAttachment(path.posix.basename(abs));
        return resolved ? stash(`![${label}](${resolved})`) : stash(label);
      }
      if (ext === '.md') {
        const rel = abs.replace(/\.md$/i, '');
        const slug = publishedByPath.get(rel) ?? publishedByName.get(path.posix.basename(rel));
        return slug ? stash(`[${label || path.posix.basename(rel)}](/blog/${slug}/)`) : stash(label || path.posix.basename(rel));
      }
      return match;
    });

    // 7) 형광펜 ==강조==
    text = text.replace(/==([^=\n]+)==/g, (_, inner) => stash(`<mark>${inner}</mark>`));

    // 8) 블록 참조 ^id
    text = text.replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/gm, '');

    // 9) 태그 줄(#태그)은 그대로 두되, 연속 빈 줄은 정리
    text = text.replace(/\n{3,}/g, '\n\n');

    return text;
  };

  return (body) => {
    // 코드 블록은 그대로 통과시킵니다.
    const lines = body.split('\n');
    const out = [];
    let inFence = false;
    let fenceChar = '';
    let buffer = [];

    const flush = () => {
      if (buffer.length > 0) {
        out.push(convertText(buffer.join('\n')));
        buffer = [];
      }
    };

    for (const line of lines) {
      const fence = line.match(/^\s*(`{3,}|~{3,})/);
      if (!inFence && fence) {
        flush();
        inFence = true;
        fenceChar = fence[1][0];
        out.push(line);
        continue;
      }
      if (inFence) {
        out.push(line);
        if (fence && fence[1][0] === fenceChar) inFence = false;
        continue;
      }
      buffer.push(line);
    }
    flush();

    return restore(out.join('\n')).replace(/\n{3,}/g, '\n\n').trim();
  };
}

// ── 동기화 ──────────────────────────────────────────────────
async function main() {
  log('── Obsidian → blog 동기화 ───────────────────────────');

  let vaultDir = LOCAL_VAULT ? path.resolve(LOCAL_VAULT) : '';
  let tempDir = '';

  if (!vaultDir) {
    if (!TOKEN) {
      warn('OBSIDIAN_TOKEN 이 없습니다. 볼트를 읽을 수 없어 동기화를 건너뜁니다.');
      process.exitCode = 1;
      return;
    }
    tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'obsidian-'));
    const url = `https://x-access-token:${TOKEN}@github.com/${REPO}.git`;
    log(`· ${REPO} (${REF}) 내려받는 중…`);
    try {
      execFileSync('git', ['clone', '--depth', '1', '--branch', REF, url, tempDir], {
        stdio: ['ignore', 'ignore', 'pipe'],
      });
    } catch (error) {
      const message = String(error.stderr ?? error.message).replaceAll(TOKEN, '***');
      warn(`볼트를 내려받지 못했습니다. 토큰 권한(Contents: Read)과 저장소 이름을 확인하세요.\n${message}`);
      process.exitCode = 1;
      return;
    }
    vaultDir = tempDir;
  }

  try {
    const scopeDir = path.join(vaultDir, ...VAULT_SCOPE.split('/'));
    if (!fs.existsSync(scopeDir)) {
      warn(`볼트에 ${VAULT_SCOPE}/ 폴더가 없습니다: ${scopeDir}`);
      process.exitCode = 1;
      return;
    }

    // 볼트 전체 첨부 파일 인덱스 (이미지 임베드 해석용)
    const allFiles = await walk(vaultDir);
    const attachments = new Map();
    for (const file of allFiles) {
      if (path.extname(file).toLowerCase() === '.md') continue;
      const key = path.basename(file).toLowerCase();
      if (!attachments.has(key)) attachments.set(key, file);
    }

    const notes = allFiles.filter(
      (file) =>
        path.extname(file).toLowerCase() === '.md' &&
        path.relative(scopeDir, file) !== '' &&
        !path.relative(scopeDir, file).startsWith('..')
    );

    log(`· ${VAULT_SCOPE}/ 노트 ${notes.length}개 확인 (볼트 전체 ${allFiles.length}개 파일 중)`);

    // 영어판 노트(<노트>.en.md)는 글로 따로 다루지 않고, 원문 노트 경로로 찾아 씁니다.
    const enNotes = new Map();
    for (const absPath of notes) {
      if (absPath.toLowerCase().endsWith(EN_SUFFIX)) {
        enNotes.set(absPath.slice(0, -EN_SUFFIX.length) + '.md', absPath);
      }
    }

    // 1차: 공개 대상 추리기
    const candidates = [];
    for (const absPath of notes.sort()) {
      if (absPath.toLowerCase().endsWith(EN_SUFFIX)) continue;
      const relFromVault = path.relative(vaultDir, absPath).split(path.sep).join('/');
      const raw = await fsp.readFile(absPath, 'utf8');
      const { data, body } = splitFrontmatter(raw);
      const flag = data[FLAG_KEY];
      if (!isTrue(flag)) continue;

      if (isTrue(data.draft) || String(data.status ?? '').toLowerCase() === 'draft') {
        warn(`   · 초안이라 건너뜀: ${relFromVault}`);
        continue;
      }
      candidates.push({ absPath, relFromVault, data, body, mtime: (await fsp.stat(absPath)).mtime });
    }

    log(`· publish: true 인 글 ${candidates.length}개`);

    // 2차: slug 정하고 중복 제거
    const usedSlugs = new Set();
    const entries = [];
    for (const candidate of candidates) {
      const relInScope = path.relative(scopeDir, candidate.absPath).split(path.sep).join('/');
      const baseName = path.basename(candidate.absPath, '.md');
      let slug = slugify(String(candidate.data.slug ?? baseName));
      if (usedSlugs.has(slug)) {
        let n = 2;
        while (usedSlugs.has(`${slug}-${n}`)) n += 1;
        slug = `${slug}-${n}`;
      }
      usedSlugs.add(slug);

      const heading = candidate.body.match(/^#\s+(.+)$/m);
      const title =
        String(candidate.data.title ?? '').trim() ||
        (heading ? heading[1].trim() : '') ||
        baseName;

      let body = candidate.body;
      // 본문 첫 H1 은 제목과 겹치므로 지웁니다.
      if (heading) {
        body = body.replace(/^\s*#\s+[^\n]*\n?/, '');
      }

      entries.push({
        ...candidate,
        relInScope,
        slug,
        title: title.replace(/^["']|["']$/g, ''),
        body,
        noteName: baseName,
      });
    }

    // 위키링크 해석용 색인
    const publishedByPath = new Map();
    const publishedByName = new Map();
    for (const entry of entries) {
      publishedByPath.set(entry.relInScope.replace(/\.md$/i, ''), entry.slug);
      publishedByName.set(entry.noteName, entry.slug);
    }

    // 이미지 복사기
    // 파일 이름은 볼트 안에서의 상대 경로로 만듭니다. 절대 경로를 쓰면
    // Actions 처럼 매번 다른 임시 폴더에 볼트를 내려받을 때 이름이 계속 바뀝니다.
    const copiedImages = [];
    const imageNameCache = new Map();
    const resolveAttachment = (name) => {
      const source = attachments.get(String(name).toLowerCase());
      if (!source) return null;
      const ext = path.extname(source).toLowerCase();
      const base = slugify(path.basename(source, path.extname(source))).slice(0, 60);
      const relSource = path.relative(vaultDir, source).split(path.sep).join('/');
      const fileName = `${base}-${shortHash(relSource)}${ext}`;
      const publicUrl = `/images/vault/${fileName}`;
      if (!imageNameCache.has(fileName)) {
        imageNameCache.set(fileName, true);
        copiedImages.push({ source, fileName });
      }
      return publicUrl;
    };

    // 3차: 변환 + 쓰기 (내용이 같은 파일은 건드리지 않습니다)
    const manifest = await readManifest();
    const written = [];
    const secretHits = [];
    const postStats = { added: 0, updated: 0, unchanged: 0 };
    const writtenTranslations = [];
    const translationStats = { added: 0, updated: 0, unchanged: 0 };

    for (const entry of entries) {
      const convert = makeConverter({
        publishedByPath,
        publishedByName,
        resolveAttachment,
        noteDir: path.posix.dirname(entry.relInScope),
      });
      const body = convert(entry.body);

      const date =
        toDate(entry.data.date) ??
        toDate(entry.data.created) ??
        toDate(entry.data.updated) ??
        gitLastCommitDate(vaultDir, entry.relFromVault) ??
        entry.mtime;

      const updated = toDate(entry.data.updated);
      const description = firstLine(
        String(entry.data.description ?? entry.data.summary ?? entry.data.excerpt ?? '').trim() ||
          paragraphAfterHeading(body) ||
          body
      );
      const tags = normalizeTags(entry.data.tags ?? entry.data.tag);
      const category = firstString(entry.data.category ?? entry.data.categories);
      const series = firstString(entry.data.series);
      const rawOrder = entry.data.seriesorder ?? entry.data.series_order ?? entry.data.order;
      const seriesOrder = Number.isFinite(Number(rawOrder)) && rawOrder !== '' && rawOrder != null
        ? Number(rawOrder)
        : null;

      const frontmatter = [
        '---',
        `title: ${yamlString(entry.title)}`,
        `description: ${yamlString(description)}`,
        `date: ${yamlDate(date)}`,
        ...(updated && updated > date ? [`updatedDate: ${yamlDate(updated)}`] : []),
        `tags: [${tags.map((tag) => yamlString(tag)).join(', ')}]`,
        ...(category ? [`category: ${yamlString(category)}`] : []),
        ...(series ? [`series: ${yamlString(series)}`] : []),
        ...(seriesOrder !== null ? [`seriesOrder: ${seriesOrder}`] : []),
        'source: obsidian',
        '---',
      ].join('\n');

      const output = `${frontmatter}\n\n${body}\n`;
      const folder = categoryFolder(category);
      const targetRel = path.posix.join('src/content/blog', folder, `${entry.slug}.md`);
      const targetAbs = path.join(REPO_ROOT, ...targetRel.split('/'));

      // 4) 경로 안전장치
      if (!targetAbs.startsWith(CONTENT_DIR + path.sep)) {
        throw new Error(`허용되지 않은 경로: ${targetAbs}`);
      }

      for (const pattern of SECRET_PATTERNS) {
        if (pattern.re.test(output)) secretHits.push(`${entry.slug}: ${pattern.label}`);
      }

      written.push(targetRel);

      // 기존 파일과 글자 하나까지 같으면 디스크를 건드리지 않습니다.
      const current = await readTextIfExists(targetAbs);
      const state = current === null ? 'added' : current === output ? 'unchanged' : 'updated';
      postStats[state] += 1;

      if (state !== 'unchanged' && !DRY_RUN) {
        await fsp.mkdir(path.dirname(targetAbs), { recursive: true });
        await fsp.writeFile(targetAbs, output, 'utf8');
      }
      if (state !== 'unchanged') {
        log(`   ${state === 'added' ? '+' : '~'} ${folder}/${entry.slug}  ← ${VAULT_SCOPE}/${entry.relInScope}`);
      }

      // 영어판: 원문이 공개될 때만 함께 옮깁니다.
      const enPath = enNotes.get(entry.absPath);
      if (enPath) {
        const { data: enData, body: enRaw } = splitFrontmatter(await fsp.readFile(enPath, 'utf8'));
        const enHeading = enRaw.match(/^#\s+(.+)$/m);
        const enTitle = (String(enData.title ?? '').trim() || (enHeading ? enHeading[1].trim() : '') || entry.title)
          .replace(/^["']|["']$/g, '');
        const enBody = convert(enHeading ? enRaw.replace(/^\s*#\s+[^\n]*\n?/, '') : enRaw);
        const enDescription = firstLine(
          String(enData.description ?? enData.summary ?? '').trim() || paragraphAfterHeading(enBody) || enBody
        );
        // 번역 기준 날짜: 영어판 노트에 적힌 값, 없으면 지금 원문의 날짜.
        const translatedFrom = toDate(enData.translatedFrom) ?? (updated && updated > date ? updated : date);
        const enOutput = [
          '---',
          `title: ${yamlString(enTitle)}`,
          `description: ${yamlString(enDescription)}`,
          `translatedFrom: ${yamlDate(translatedFrom)}`,
          'source: obsidian',
          '---',
          '',
          enBody,
          '',
        ].join('\n');

        const enRel = path.posix.join('src/content/translations/en', `${entry.slug}.md`);
        const enAbs = path.join(REPO_ROOT, ...enRel.split('/'));
        if (!enAbs.startsWith(TRANSLATION_DIR + path.sep)) {
          throw new Error(`허용되지 않은 경로: ${enAbs}`);
        }
        for (const pattern of SECRET_PATTERNS) {
          if (pattern.re.test(enOutput)) secretHits.push(`${entry.slug} (en): ${pattern.label}`);
        }
        writtenTranslations.push(enRel);

        const enCurrent = await readTextIfExists(enAbs);
        const enState = enCurrent === null ? 'added' : enCurrent === enOutput ? 'unchanged' : 'updated';
        translationStats[enState] += 1;
        if (enState !== 'unchanged' && !DRY_RUN) {
          await fsp.mkdir(TRANSLATION_DIR, { recursive: true });
          await fsp.writeFile(enAbs, enOutput, 'utf8');
        }
        if (enState !== 'unchanged') {
          log(`   ${enState === 'added' ? '+' : '~'} en/${entry.slug}  ← ${VAULT_SCOPE}/${path.relative(scopeDir, enPath).split(path.sep).join('/')}`);
        }
      }
    }

    // 5) 이미지 복사 (바이트가 같은 파일은 건너뜁니다)
    if (!DRY_RUN && copiedImages.length > 0) {
      await fsp.mkdir(IMAGE_DIR, { recursive: true });
    }
    const imageStats = { added: 0, updated: 0, unchanged: 0 };
    for (const image of copiedImages) {
      const targetAbs = path.join(IMAGE_DIR, image.fileName);
      if (!targetAbs.startsWith(IMAGE_DIR + path.sep)) {
        throw new Error(`허용되지 않은 경로: ${targetAbs}`);
      }

      const same = await sameBytes(image.source, targetAbs);
      const state = same ? 'unchanged' : fs.existsSync(targetAbs) ? 'updated' : 'added';
      imageStats[state] += 1;

      if (!same && !DRY_RUN) await fsp.copyFile(image.source, targetAbs);
      if (!same) log(`   ${state === 'added' ? '+' : '~'} 이미지 ${image.fileName}`);
    }

    // 6) 이전에 동기화한 파일 정리 (스크립트가 만든 것만)
    const removed = [];
    if (!NO_PRUNE) {
      const keep = new Set(written);
      for (const stale of manifest.posts) {
        if (keep.has(stale)) continue;
        const abs = path.join(REPO_ROOT, ...stale.split('/'));
        if (!abs.startsWith(CONTENT_DIR + path.sep)) continue;
        if (!fs.existsSync(abs)) continue;
        const head = (await fsp.readFile(abs, 'utf8')).slice(0, 400);
        if (!/^---[\s\S]*source:\s*obsidian/m.test(head)) {
          warn(`   ! 손으로 쓴 글 같아 지우지 않습니다: ${stale}`);
          continue;
        }
        if (!DRY_RUN) await fsp.unlink(abs);
        removed.push(stale);
        log(`   − ${stale} (더 이상 공개 글이 아님)`);
      }

      const keepTranslations = new Set(writtenTranslations);
      for (const stale of manifest.translations) {
        if (keepTranslations.has(stale)) continue;
        const abs = path.join(REPO_ROOT, ...stale.split('/'));
        if (!abs.startsWith(TRANSLATION_DIR + path.sep)) continue;
        if (!fs.existsSync(abs)) continue;
        const head = (await fsp.readFile(abs, 'utf8')).slice(0, 400);
        if (!/^---[\s\S]*source:\s*obsidian/m.test(head)) {
          warn(`   ! 손으로 쓴 영어판 같아 지우지 않습니다: ${stale}`);
          continue;
        }
        if (!DRY_RUN) await fsp.unlink(abs);
        removed.push(stale);
        log(`   − ${stale} (원문이 더 이상 공개 글이 아니거나 영어판 노트가 없음)`);
      }

      const keepImages = new Set(copiedImages.map((image) => image.fileName));
      for (const stale of manifest.images) {
        if (keepImages.has(stale)) continue;
        const abs = path.join(IMAGE_DIR, stale);
        if (!abs.startsWith(IMAGE_DIR + path.sep)) continue;
        if (!fs.existsSync(abs)) continue;
        if (!DRY_RUN) await fsp.unlink(abs);
        removed.push(`public/images/vault/${stale}`);
      }

      // 카테고리가 바뀌어 비게 된 하위 폴더를 정리합니다.
      if (!DRY_RUN && fs.existsSync(CONTENT_DIR)) {
        for (const dirent of await fsp.readdir(CONTENT_DIR, { withFileTypes: true })) {
          if (!dirent.isDirectory()) continue;
          const abs = path.join(CONTENT_DIR, dirent.name);
          if (!abs.startsWith(CONTENT_DIR + path.sep)) continue;
          if ((await fsp.readdir(abs)).length === 0) await fsp.rmdir(abs);
        }
      }
    }

    // 7) manifest 저장 — 바뀐 것이 없으면 syncedAt 만 바꾸려고 다시 쓰지 않습니다.
    const nextManifest = {
      note: 'scripts/sync-from-obsidian.mjs 가 자동으로 관리합니다. 직접 고치지 마세요.',
      syncedAt: new Date().toISOString(),
      posts: written,
      translations: writtenTranslations,
      images: copiedImages.map((image) => image.fileName),
    };

    const added = postStats.added + translationStats.added + imageStats.added;
    const updated = postStats.updated + translationStats.updated + imageStats.updated;
    const unchanged = postStats.unchanged + translationStats.unchanged + imageStats.unchanged;
    const removedCount = removed.length;
    const hasChange = added + updated + removedCount > 0;
    const manifestStale =
      !manifest.exists ||
      !sameList(manifest.posts, nextManifest.posts) ||
      !sameList(manifest.translations, nextManifest.translations) ||
      !sameList(manifest.images, nextManifest.images);

    let manifestWritten = false;
    if (!DRY_RUN && (hasChange || manifestStale)) {
      await fsp.writeFile(MANIFEST_PATH, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8');
      manifestWritten = true;
    }

    log('────────────────────────────────────────────────────');
    log(`${DRY_RUN ? '[dry-run] ' : ''}추가 ${added} · 수정 ${updated} · 유지 ${unchanged} · 삭제 ${removedCount}`);
    log(`  · 글   추가 ${postStats.added} · 수정 ${postStats.updated} · 유지 ${postStats.unchanged}`);
    log(`  · 영어판 추가 ${translationStats.added} · 수정 ${translationStats.updated} · 유지 ${translationStats.unchanged}`);
    log(`  · 이미지 추가 ${imageStats.added} · 수정 ${imageStats.updated} · 유지 ${imageStats.unchanged}`);
    if (!hasChange) {
      log(
        manifestWritten
          ? '· 바뀐 내용이 없어 .sync-manifest.json 만 새로 만들었습니다.'
          : '· 바뀐 내용이 없어 .sync-manifest.json 도 다시 쓰지 않았습니다.'
      );
    }
    if (written.length === 0) {
      log(`공개할 글이 없습니다. 옵시디언 노트 frontmatter 에 \`${FLAG_KEY}: true\` 를 넣었는지 확인하세요.`);
    }
    if (secretHits.length > 0) {
      warn('\n⚠ 비밀값으로 보이는 문자열이 있습니다. 공개 전에 직접 확인하세요.');
      for (const hit of secretHits) warn(`   - ${hit}`);
    }
    if (DRY_RUN) log('(dry-run 이므로 파일을 쓰지 않았습니다)');
  } finally {
    if (tempDir) await fsp.rm(tempDir, { recursive: true, force: true });
  }
}

/** 첫 문단(문단이 짧으면 다음 문단까지)을 설명으로 씁니다. */
function paragraphAfterHeading(body) {
  const paragraphs = body
    .replace(/```[\s\S]*?```/g, '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith('#') && !p.startsWith('|') && !p.startsWith('>') && !p.startsWith('!['));
  const first = paragraphs[0];
  if (!first) return '';
  return firstLine(first);
}

async function readManifest() {
  try {
    const parsed = JSON.parse(await fsp.readFile(MANIFEST_PATH, 'utf8'));
    return {
      exists: true,
      posts: Array.isArray(parsed.posts) ? parsed.posts : [],
      translations: Array.isArray(parsed.translations) ? parsed.translations : [],
      images: Array.isArray(parsed.images) ? parsed.images : [],
    };
  } catch {
    return { exists: false, posts: [], translations: [], images: [] };
  }
}

main().catch((error) => {
  warn(`동기화 실패: ${error?.stack ?? error}`);
  process.exitCode = 1;
});
