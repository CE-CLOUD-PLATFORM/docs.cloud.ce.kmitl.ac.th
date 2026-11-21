import React, { useEffect, useRef } from 'react';
import { gsap } from '../story/gsap';
import { STATS } from '../story/content';

export const Numbers: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof window === 'undefined' || !window.matchMedia) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const counters = gsap.utils.toArray<HTMLElement>('.stat-number', section);
      counters.forEach((el) => {
        const target = Number(el.dataset.target ?? '0');
        const suffix = el.dataset.suffix ?? '';
        const obj = { val: 0 };
        gsap.to(obj, {
          val: target,
          duration: 1.2,
          ease: 'power2.out',
          snap: { val: 1 },
          scrollTrigger: {
            trigger: section,
            start: 'top 80%',
            toggleActions: 'play none none none',
          },
          onUpdate: () => {
            el.textContent = `${Math.round(obj.val)}${suffix}`;
          },
        });
      });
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
          <div key={stat.label} className="space-y-2">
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
