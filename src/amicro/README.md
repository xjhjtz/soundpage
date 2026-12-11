# Amicro components

These are local source copies from the user's `personal-homepage` project
(`src/components/amicro`), adapted only where the SoundPage TypeScript path
requires it. They keep the original Amicro easing and behaviour.

- `FadeUp.tsx` — entrance transition on mount.
- `Stagger.tsx` — one viewport observer, staggered children.
- `CountUp.tsx` — spring-driven number, no React re-render per frame.
- `TextReveal.tsx` — masked line-by-line slide-up (reserved for editorial
  moments; the library header currently uses `FadeUp`).

Design tokens in `src/styles.css` follow the Amicro palette, spacing and
`[0.16, 1, 0.3, 1]` easing language, with a warmer paper/ink palette specific
to this product. Amicro is MIT licensed. See the upstream project:
<https://github.com/Subhan-code/Amicro--Micro-transitions->.
