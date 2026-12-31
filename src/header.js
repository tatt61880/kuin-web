(function () {
  'use strict';

  const header = document.querySelector('.page-header');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  }).observe(header);

  const title = header.querySelector('.page-title');
  function updateTitleLink() {
    title.toggleAttribute('href', window.scrollY > 0);
  }
  updateTitleLink();
  window.addEventListener('scroll', updateTitleLink);
  window.addEventListener('pageshow', updateTitleLink);
  title.addEventListener('click', (event) => {
    if (!title.hasAttribute('href') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // 編集中のコードや共有URLのフラグメントを保ったまま先頭に戻る。
    event.preventDefault();
    window.scrollTo({ top: 0 });
  });
})();
