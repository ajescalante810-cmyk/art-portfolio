/* Ruled pages (Paintings, About, CV, Contact): lines draw first, then the content fades in.
   All motion lives in custom.css; this only marks what has come into view. */
(function () {
  var root = document.querySelector('.ruled .page__content');
  if (!root) return;
  var parts = [].slice.call(root.querySelectorAll(
    ':scope > :not(style):not(script):not(.paintings-grid):not(.rows), .rows > *, .paintings-grid > *'));
  var title = document.getElementById('page-title');
  if (title) parts.push(title);
  root.classList.add('is-seen');
  if (!('IntersectionObserver' in window)) {
    parts.forEach(function (el) { el.classList.add('is-seen'); });
    return;
  }
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-seen');
      seen.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  parts.forEach(function (el) { seen.observe(el); });
  // Things scrolled to later should not wait for the opening sequence.
  setTimeout(function () { document.body.classList.add('is-opened'); }, 1300);
})();
