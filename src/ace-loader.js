(function () {
  'use strict';

  // 他のサイトからも、ローダーと同じリポジトリの Ace を参照する。
  const base = new URL('../src-noconflict/', document.currentScript.src);
  let ready;

  window.loadKuinAce = () => {
    ready ??= load().catch((error) => {
      console.error(error);
      return null;
    });
    return ready;
  };

  async function getHashes() {
    // ビルド前のローカル環境や対応表の取得失敗時は元のファイル名で読み込む。
    if (base.protocol === 'file:') return {};
    try {
      const response = await fetch(new URL('hashes.json', base), { cache: 'no-store' });
      if (response.ok) return (await response.json()) ?? {};
    } catch (error) {
      console.warn(error);
    }
    return {};
  }

  async function load() {
    const hashes = await getHashes();
    function url(file) {
      const src = new URL(file, base);
      if (hashes[file]) src.searchParams.set('v', hashes[file]);
      return src.href;
    }

    await loadScript(url('ace.js'));
    await loadScript(url('ext-language_tools.js'));
    const { ace } = window;
    ace.config.set('basePath', base.href);
    ace.config.setModuleUrl('ace/theme/kuin', url('theme-kuin.js'));
    ace.config.setModuleUrl('ace/mode/kuin', url('mode-kuin.js'));
    ace.config.setModuleUrl('ace/snippets/kuin', url('snippets/kuin.js'));
    ace.config.setModuleUrl('ace/ext/searchbox', url('ext-searchbox.js'));
    return ace;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error('読み込みに失敗しました。' + src));
      document.head.appendChild(script);
    });
  }
})();
