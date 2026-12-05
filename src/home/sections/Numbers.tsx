import React, { useEffect, useRef } from 'react';
import { gsap } from '../story/gsap';
import { STATS } from '../story/content';

export const Numbers: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof window === 'undefined' || !window.matchMedia) return;

    const mm = gsap.matchMedia(section);
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.stat-card', section);
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top 82%',
          toggleActions: 'play none none none',
        },
      });
      tl.fromTo(cards, { autoAlpha: 0, y: 20 }, {
        autoAlpha: 1, y: 0, duration: 0.75, stagger: 0.12, ease: 'power2.out',
      }, 0);
      const counters = gsap.utils.toArray<HTMLElement>('.stat-number', section);
      const originalText = counters.map((el) => el.textContent);
      counters.forEach((el, index) => {
        const target = Number(el.dataset.target ?? '0');
        const suffix = el.dataset.suffix ?? '';
        const decimals = Number.isInteger(target) ? 0 : 1;
        const obj = { val: 0 };
        tl.to(obj, {
          val: target,
          duration: 1.4,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = `${obj.val.toFixed(decimals)}${suffix}`;
          },
        }, index * 0.12);
      });
      // GSAP reverts styles; restore text as well when the motion preference changes.
      return () => counters.forEach((el, index) => { el.textContent = originalText[index]; });
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="CE Cloud by the numbers"
      className="border-t border-gray-100 bg-white py-16 sm:py-24 px-6"
    >
      <div className="mx-auto max-w-[1040px] grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-10">
        {STATS.map((stat) => (
          <div key={stat.label} className="stat-card space-y-2">
            <div
              className="stat-number text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-gray-900"
              data-target={stat.value}
              data-suffix={stat.suffix}
            >
              {stat.value}
              {stat.suffix}
            </div>
            <p className="text-sm text-gray-500">{stat.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
