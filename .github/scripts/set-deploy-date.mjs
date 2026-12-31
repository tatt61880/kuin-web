import fs from 'node:fs';

// ソースを変更せず、配信用HTMLのヘッダーにあるLOCALだけを置き換える。
export function setDeployDate(html, now) {
  const marker = '<span id="version-info">LOCAL</span>';
  const header = html.replace(/<!--[\s\S]*?-->/g, '').match(/<header\b[^>]*>[\s\S]*?<\/header>/g);
  if (header?.length !== 1 || !header[0].includes(marker) || html.split(marker).length !== 2) {
    throw new Error('ヘッダーのバージョン欄を一意に特定できません。');
  }

  const timestamp = now.toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const [date, time] = timestamp.split(' ');
  const version = 'v' + date.replaceAll('/', '.');
  const datetime = `${date.replaceAll('/', '-')}T${time}+09:00`;
  const label = `<time class="version-info" datetime="${datetime}" aria-description="${timestamp} JST" tabindex="0">${version}</time>`;
  return html.replace(marker, marker.replace('LOCAL', label));
}

export const pages = ['index.html', 'about.html'];

if (import.meta.main) {
  const now = new Date();
  for (const page of pages) {
    const file = `dist/${page}`;
    fs.writeFileSync(file, setDeployDate(fs.readFileSync(file, 'utf8'), now));
  }
}
