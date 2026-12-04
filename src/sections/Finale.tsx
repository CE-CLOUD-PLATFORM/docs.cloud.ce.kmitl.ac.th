import React, { Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from '../story/gsap';
import { createStageState, type StageState } from '../story/stageState';
import {
  ADVISORS,
  BUILT_BY,
  SPECIAL_THANKS,
  FELLOWS_THANKS,
  type BuiltByEntry,
} from '../data/credits';
import { CeCloudLogo } from '../components/CeCloudLogo';

const LazyRackViewer3D = React.lazy(() =>
  import('../components/RackViewer3D').then((m) => ({ default: m.RackViewer3D }))
);

const BuiltByPerson: React.FC<{ person: BuiltByEntry }> = ({ person }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <li className="flex items-center gap-3">
      <div className="h-10 w-10 shrink-0 rounded-full border border-gray-200 bg-orange-50 flex items-center justify-center overflow-hidden">
        {person.avatarUrl && !imgError ? (
          <img
            src={person.avatarUrl}
            alt={person.name}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="font-mono text-xs font-semibold text-orange-700">
            {person.initials}
          </span>
        )}
      </div>
      <span className="text-sm font-medium text-gray-900">{person.name}</span>
    </li>
  );
};

export const Finale: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [shouldMountRack, setShouldMountRack] = useState<boolean>(
    () => typeof IntersectionObserver === 'undefined'
  );
  const stateRef = useRef<StageState>({
    ...createStageState(),
    build: 1,
    camTheta: 0.3,
    camPhi: 1.48,
    camRadius: 13.4,
    camTargetY: -0.1,
    networkWiring: 1,
    doorClose: 0,
  });

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || shouldMountRack || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldMountRack(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px' }
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [shouldMountRack]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof window === 'undefined' || !window.matchMedia) return;

    const mm = gsap.matchMedia(section);

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.to('.finale-glow-warm', {
        x: 36,
        y: -24,
        scale: 1.08,
        duration: 9,
        ease: 'sine.inOut',
        repeat: -1,
        yoyo: true,
      });
      gsap.to('.finale-glow-cool', {
        x: -32,
        y: 28,
        scale: 1.06,
        duration: 11,
        ease: 'sine.inOut',
        repeat: -1,
        yoyo: true,
      });
      gsap.to('.finale-ring-outer', {
        rotation: 360,
        duration: 55,
        ease: 'none',
        repeat: -1,
        transformOrigin: '50% 50%',
      });
      gsap.to('.finale-ring-inner', {
        rotation: -360,
        duration: 42,
        ease: 'none',
        repeat: -1,
        transformOrigin: '50% 50%',
      });
    });

    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const state = stateRef.current;
      state.build = 1;
      state.camTheta = 0.48;
      state.camPhi = 1.48;
      state.camRadius = 13.8;
      state.camTargetY = -0.1;
      state.networkWiring = 1;
      state.doorClose = 0;

      const logoRing = section.querySelector<SVGPathElement>('.logo-ring');
      const logoCore = section.querySelector<SVGPathElement>('.logo-core');
      const logoLetters = gsap.utils.toArray<SVGPathElement>('.logo-letter', section);
      const creditNodes = gsap.utils.toArray<HTMLElement>('.finale-credit', section);

      gsap.set(logoRing, { autoAlpha: 0, scale: 0.65, rotation: -140, transformOrigin: '332px 253px' });
      gsap.set(logoCore, { autoAlpha: 0, scale: 0.4, transformOrigin: '332px 253px' });
      gsap.set(logoLetters, { autoAlpha: 0, y: 18 });
      gsap.set('.finale-sub', { autoAlpha: 0, y: 12 });
      gsap.set(creditNodes, { autoAlpha: 0, y: 16 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top 78%',
          toggleActions: 'play none none none',
        },
      });

      tl.to(logoRing, {
        autoAlpha: 1,
        scale: 1,
        rotation: 0,
        duration: 0.5,
        ease: 'power2.out',
      })
        .to(logoCore, { autoAlpha: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, '<0.1')
        .to(
          logoLetters,
          { autoAlpha: 1, y: 0, stagger: 0.025, duration: 0.35, ease: 'power2.out' },
          '<0.1'
        )
        .to('.finale-sub', { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power2.out' }, '<0.1')
        .to(
          state,
          { camTheta: 0.28, camPhi: 1.48, camRadius: 13.2, camTargetY: -0.1, duration: 1.1, ease: 'sine.inOut' },
          0
        )
        .to(
          creditNodes,
          { autoAlpha: 1, y: 0, stagger: 0.06, duration: 0.4, ease: 'power2.out' },
          0.15
        );

      return () => {
        Object.assign(state, createStageState(), {
          build: 1, networkWiring: 1, doorClose: 0,
          camTheta: 0.3, camPhi: 1.48, camRadius: 13.4, camTargetY: -0.1,
        });
      };
    });

    return () => {
      mm.revert();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="CE Cloud Platform Finale and Credits"
      className="relative border-t border-gray-100 bg-white md:min-h-screen lg:h-screen lg:overflow-hidden px-6 py-12 md:py-10 lg:py-8 flex flex-col justify-center"
    >
      {/* Minimal Animated Background (dot matrix + soft breathing ambient washes) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            maskImage: 'radial-gradient(ellipse 72% 68% at 50% 50%, #000 35%, transparent 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 72% 68% at 50% 50%, #000 35%, transparent 100%)',
          }}
        />
        <div
          className="finale-glow-warm absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[560px] w-[560px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(249, 115, 22, 0.13) 0%, rgba(249, 115, 22, 0.03) 45%, rgba(249, 115, 22, 0) 72%)',
          }}
        />
        <div
          className="finale-glow-cool absolute left-[44%] top-[56%] -translate-x-1/2 -translate-y-1/2 h-[460px] w-[460px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(56, 189, 248, 0.05) 0%, rgba(56, 189, 248, 0) 70%)',
          }}
        />
        {/* Subtle rotating orange orbital arcs inspired by the CE Cloud Platform mark */}
        <svg
          viewBox="0 0 600 600"
          className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 h-[520px] w-[520px] sm:h-[620px] sm:w-[620px]"
        >
          <circle
            className="finale-ring-outer"
            cx="300"
            cy="300"
            r="268"
            fill="none"
            stroke="#f97316"
            strokeOpacity="0.14"
            strokeWidth="1.25"
            strokeDasharray="180 60 40 60"
            strokeLinecap="round"
          />
          <circle
            className="finale-ring-inner"
            cx="300"
            cy="300"
            r="214"
            fill="none"
            stroke="#f97316"
            strokeOpacity="0.09"
            strokeWidth="1"
            strokeDasharray="12 22"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1200px] md:h-full flex flex-col justify-between gap-4">
        {/* Animated CE Cloud Platform Logo Header */}
        <header className="text-center space-y-2 shrink-0 pt-2">
          <h2 className="sr-only">CE Cloud Platform</h2>
          <div className="flex justify-center">
            <CeCloudLogo className="h-20 sm:h-24 w-auto" />
          </div>
          <p className="finale-sub font-mono text-xs uppercase tracking-widest text-orange-600/80">
            Give people wonderful tools, and they&apos;ll do wonderful things.
          </p>
        </header>

        {/* Centered 3D Rack Surrounded by Left/Right Credits */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 items-center gap-6">
          {/* Left Side: Advisor + Built by */}
          <div className="md:col-span-3 flex flex-col justify-center gap-7 order-2 md:order-1 text-left">
            <div className="finale-credit space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-widest text-gray-400">
                Advisor
              </p>
              <ul className="space-y-1 text-sm font-medium text-gray-900">
                {ADVISORS.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>

            <div className="finale-credit space-y-2.5">
              <p className="font-mono text-[11px] uppercase tracking-widest text-gray-400">
                Built by
              </p>
              <ul className="space-y-2.5">
                {BUILT_BY.map((person, idx) => (
                  <BuiltByPerson key={`${person.name}-${idx}`} person={person} />
                ))}
              </ul>
            </div>
          </div>

          {/* Center 3D Rack with Open Front & Rear Doors */}
          <div className="md:col-span-6 h-[340px] sm:h-[400px] md:h-[460px] lg:h-full lg:max-h-[540px] w-full order-1 md:order-2 flex flex-col">
            <div className="flex-1 min-h-0">
              {shouldMountRack ? (
                <Suspense
                  fallback={
                    <div className="flex h-full w-full items-center justify-center bg-transparent text-sm text-gray-400">
                      Loading 3D rack...
                    </div>
                  }
                >
                  <LazyRackViewer3D
                    stateRef={stateRef}
                    allowDoorToggle={true}
                    defaultDoorsOpen={true}
                    enableInspectControls={true}
                    transparentBackground={true}
                  />
                </Suspense>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-transparent text-sm text-gray-400">
                  Loading 3D rack...
                </div>
              )}
            </div>
          </div>

          {/* Right Side: With thanks to (2 columns, same col-span-3 width) + NaCl Fellows */}
          <div className="md:col-span-3 flex flex-col justify-center order-3 md:text-right">
            <div className="finale-credit space-y-4">
              <div className="space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-widest text-gray-400">
                  With thanks to
                </p>
                <ul className="grid grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-x-4 gap-y-2">
                  {SPECIAL_THANKS.map((item) => (
                    <li key={item.name} className="leading-tight">
                      <div className="text-xs font-medium text-gray-900">{item.name}</div>
                      <div className="text-[11px] text-gray-500">{item.role}</div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-gray-100 pt-3 space-y-1">
                <p className="text-xs font-medium text-gray-900">{FELLOWS_THANKS.title}</p>
                <p className="text-[11px] text-gray-500 leading-snug">{FELLOWS_THANKS.note}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
