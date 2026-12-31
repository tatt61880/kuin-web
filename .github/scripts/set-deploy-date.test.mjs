import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { pages, setDeployDate } from './set-deploy-date.mjs';

const marker = '<span id="version-info">LOCAL</span>';

for (const page of pages) {
  const source = fs.readFileSync(new URL(`../../${page}`, import.meta.url), 'utf8');

  test(`${page} で日本時間の年明けに日付と時刻が切り替わり、ヘッダー以外は変わらない`, () => {
    const html = source + '<!-- LOCAL -->';
    for (const [utc, day, time] of [
      ['2026-12-31T14:59:59Z', '2026/12/31', '23:59:59'],
      ['2026-12-31T15:00:00Z', '2027/01/01', '00:00:00'],
    ]) {
      const result = setDeployDate(html, new Date(utc));
      const datetime = `${day.replaceAll('/', '-')}T${time}+09:00`;
      const label = `<time class="version-info" datetime="${datetime}" aria-description="${day} ${time} JST" tabindex="0">v${day.replaceAll('/', '.')}</time>`;
      assert.equal(result, html.replace(marker, marker.replace('LOCAL', label)));
    }
  });

  test(`${page} のバージョン欄がない、別の場所にある、重複している場合は処理を止める`, () => {
    const absent = source.replace(marker, '');
    for (const html of [absent, absent + marker, source + marker, source.replace(marker, `<!-- ${marker} -->`)]) {
      assert.throws(() => setDeployDate(html, new Date()), /バージョン欄/);
    }
  });
}
