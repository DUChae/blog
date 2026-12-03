// 글마다 제목을 넣은 1200x630 공유 미리보기 PNG를 빌드 때 만드는 엔드포인트
import { readFile } from 'node:fs/promises';
import type { APIRoute, GetStaticPaths } from 'astro';
import satori from 'satori';
import sharp from 'sharp';
import { SITE } from '../../../consts';
import { categoryLabelEn, seriesLabelEn } from '../../../lib/i18n';
import { getPosts, postSlug, translationOf } from '../../../lib/posts';

export const getStaticPaths = (async () => {
  const paths = [];
  for (const post of await getPosts()) {
    const slug = postSlug(post);
    const { title, category, series } = post.data;
    paths.push({ params: { lang: 'ko', slug }, props: { title, label: series ?? category ?? '' } });
    const en = await translationOf(post);
    if (en) {
      const label = series ? seriesLabelEn(series) : category ? categoryLabelEn(category) : '';
      paths.push({ params: { lang: 'en', slug }, props: { title: en.data.title, label } });
    }
  }
  return paths;
}) satisfies GetStaticPaths;

// 서체는 빌드 한 번에 한 번만 읽습니다. satori 는 woff2 를 못 읽어 TTF 를 씁니다.
let font: Promise<Buffer> | null = null;

const PAPER = '#ece5d3';
const INK = '#15130f';
const AMBER = '#c98a12';

// Black Han Sans 에 없는 글자(가운뎃점·en dash·이모지)를 있는 글자로 바꿉니다. 없는 글자는 빈칸으로 찍힙니다.
function printable(text: string): string {
  return text
    .replace(/\s*·\s*/g, ' / ')
    .replace(/–/g, '-')
    .replace(/\p{Extended_Pictographic}\uFE0F?\s*/gu, '')
    .trim();
}

function titleSize(title: string): number {
  if (title.length <= 18) return 96;
  if (title.length <= 32) return 80;
  if (title.length <= 48) return 66;
  return 56;
}

export const GET: APIRoute = async ({ props }) => {
  const title = printable((props as { title: string }).title);
  const label = printable((props as { label: string }).label);
  // 빌드는 프로젝트 루트에서 돕니다.
  font ??= readFile('src/assets/fonts/BlackHanSans-Regular.ttf');

  const svg = await satori(
    {
      type: 'div',
      props: {
        style: {
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: PAPER,
          color: INK,
          fontFamily: 'Black Han Sans',
          borderLeft: `24px solid ${AMBER}`,
        },
        children: [
          { type: 'div', props: { style: { fontSize: 30, letterSpacing: 2 }, children: label || SITE.shortTitle } },
          {
            type: 'div',
            props: {
              style: {
                fontSize: titleSize(title),
                lineHeight: 1.2,
                wordBreak: 'keep-all',
                textShadow: `5px 5px 0 ${AMBER}`,
                lineClamp: 4,
              },
              children: title,
            },
          },
          {
            type: 'div',
            props: {
              style: { display: 'flex', justifyContent: 'space-between', fontSize: 30, borderTop: `4px solid ${INK}`, paddingTop: 20 },
              children: [
                // Black Han Sans 에는 가운뎃점(·)이 없어 짧은 이름을 씁니다.
                { type: 'span', props: { children: SITE.shortTitle } },
                { type: 'span', props: { children: SITE.role } },
              ],
            },
          },
        ],
      },
    },
    { width: 1200, height: 630, fonts: [{ name: 'Black Han Sans', data: await font, weight: 400, style: 'normal' }] }
  );

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
