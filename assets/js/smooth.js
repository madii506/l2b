// Smooth, inertial scrolling on desktop (Lenis), with in-page links that glide instead of jump.
// Touch screens and reduced-motion keep the browser's own scrolling.
export async function smoothScroll(offset = -70) {
  if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  try {
    const { default: Lenis } = await import('./vendor/lenis.mjs');
    const lenis = new Lenis({ autoRaf: true, lerp: 0.095, smoothWheel: true, allowNestedScroll: true });
    document.addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
      const id = a.getAttribute('href'); if (id.length < 2) return;
      const el = document.querySelector(id); if (!el) return;
      e.preventDefault();
      lenis.scrollTo(el, { offset: el.id === 'top' ? 0 : offset, duration: 1.3 });
      history.pushState(null, '', id);
    });
    return lenis;
  } catch (e) { return null; }
}
