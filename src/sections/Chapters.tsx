import React, { useEffect, useRef } from 'react';
import { gsap } from '../story/gsap';
import { CHAPTERS } from '../story/content';

export const Chapters: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof window === 'undefined' || !window.matchMedia) return;

    const mm = gsap.matchMedia();
    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const kickers = gsap.utils.toArray<HTMLElement>('.chapter-kicker', section);
      const bodies = gsap.utils.toArray<HTMLElement>('.chapter-body', section);

      gsap.set(kickers[0], { autoAlpha: 1, y: 0 });
      gsap.set(bodies[0], { autoAlpha: 1, y: 0 });
      kickers.slice(1).forEach((el) => gsap.set(el, { autoAlpha: 0, y: 24 }));
      bodies.slice(1).forEach((el) => gsap.set(el, { autoAlpha: 0, y: 36 }));

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: '+=200%',
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
        },
      });

      // Thin vertical progress bar fills across the whole section
      tl.fromTo('.chapters-progress', { scaleY: 0 }, { scaleY: 1, ease: 'none', duration: 3 }, 0);

      CHAPTERS.forEach((_, idx) => {
        const at = idx * 1.1;
        if (idx > 0) {
          tl.to(kickers[idx], { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' }, at)
            .to(bodies[idx], { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' }, at);
        }
        if (idx < CHAPTERS.length - 1) {
          const outAt = at + 0.7;
          tl.to(kickers[idx], { autoAlpha: 0, y: -24, duration: 0.35, ease: 'power2.in' }, outAt)
            .to(bodies[idx], { autoAlpha: 0, y: -32, duration: 0.35, ease: 'power2.in' }, outAt);
        }
      });
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="The Story of CE Cloud"
      className="border-t border-gray-100 bg-white md:h-screen md:overflow-hidden px-6 py-16 md:py-0"
    >
      <div className="mx-auto max-w-[1040px] md:h-full md:flex md:items-center">
        <div className="relative w-full grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-12 items-center md:pl-8">
          {/* Vertical scroll progress hairline (desktop) */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute left-0 top-1/2 -translate-y-1/2 h-48 w-[2px] bg-gray-100"
          >
            <div className="chapters-progress h-full w-full origin-top bg-gray-900" />
          </div>

          {/* Chapters: paired kicker + body on mobile, split-column pinned layers on md+ */}
          {CHAPTERS.map((c, idx) => (
            <React.Fragment key={c.number}>
              <div className="layer chapter-kicker md:col-span-5 md:col-start-1 md:row-start-1 space-y-2">
                <p className="font-mono text-xs uppercase tracking-widest text-gray-400">
                  {c.number} · {c.kicker}
                </p>
                <h2 className="section-title font-semibold text-gray-900">{c.title}</h2>
              </div>
              <p
                className={`layer chapter-body md:col-span-7 md:col-start-6 md:row-start-1 text-base sm:text-lg text-gray-600 leading-relaxed ${
                  idx < CHAPTERS.length - 1 ? 'mb-8 md:mb-0' : ''
                }`}
              >
                {c.body}
              </p>
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
};
