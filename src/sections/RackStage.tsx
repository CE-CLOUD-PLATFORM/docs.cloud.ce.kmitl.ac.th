import React, { Suspense, useEffect, useRef } from 'react';
import { gsap } from '../story/gsap';
import { HERO, TIERS } from '../story/content';
import { createStageState, type StageState } from '../story/stageState';

const LazyRackViewer3D = React.lazy(() =>
  import('../components/RackViewer3D').then((m) => ({ default: m.RackViewer3D }))
);

export const RackStage: React.FC = () => {
  const stageRef = useRef<HTMLElement | null>(null);
  const stateRef = useRef<StageState>({
    ...createStageState(),
    // Default to fully built so mobile, reduced-motion, and SSR/tests see the complete rack
    build: 1,
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof window === 'undefined' || !window.matchMedia) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const state = stateRef.current;
      state.build = 0;
      state.camTheta = 0.36;
      state.camPhi = 1.54;
      state.camRadius = 14.0;
      state.camTargetY = -0.25;
      state.tier = 'none';
      state.dim = 0;
      state.powerFlow = 0;
      state.vaporCloud = 0;
      state.networkWiring = 0;

      const tierLayers = TIERS.map((t) => stage.querySelector(`.tier-${t.id}`));
      const heroEl = stage.querySelector<HTMLElement>('.layer.hero');
      const getCenterOffsetX = (el: HTMLElement | null) =>
        el ? window.innerWidth / 2 - (el.offsetLeft + el.offsetWidth / 2) : 0;

      gsap.set('.rack-canvas-wrap', { autoAlpha: 0, scale: 0.96 });
      gsap.set('.layer.hero', {
        autoAlpha: 1,
        y: 0,
        x: () => getCenterOffsetX(heroEl),
        scale: 1.06,
      });
      gsap.set('.hero-scroll-cue', { autoAlpha: 1, y: 0 });
      gsap.set(tierLayers, { autoAlpha: 0, y: 40 });

      const tl = gsap.timeline({
        defaults: { ease: 'power1.inOut' },
        scrollTrigger: {
          trigger: stage,
          start: 'top top',
          end: '+=520%',
          pin: true,
          scrub: 1,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });

      // 0 -> 1. Hero shifts from center to left while 3D rack fades in and begins building
      tl.to('.hero-scroll-cue', { autoAlpha: 0, y: -10, duration: 0.35 }, 0)
        .to('.layer.hero', { x: 0, scale: 1, duration: 0.9, ease: 'power2.out' }, 0)
        .to('.rack-canvas-wrap', { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'power2.out' }, 0.15)
        // 1. Rack assembles bottom-to-top with a gentle camera settle
        .to(
          state,
          {
            build: 1,
            camTheta: 0.3,
            camPhi: 1.48,
            camRadius: 13.4,
            camTargetY: -0.1,
            duration: 2.6,
            ease: 'none',
          },
          0.2
        )
        .to('.layer.hero', { autoAlpha: 0, y: -36, duration: 0.55 }, '>-0.55')
        // 2. Power tier: glide down to UPS & Battery + illuminate PDU power bus
        .to(state, {
          camTheta: -0.36,
          camPhi: 1.58,
          camRadius: 6.4,
          camTargetY: -3.45,
          dim: 1,
          powerFlow: 1,
          duration: 1.1,
          onStart: () => {
            state.tier = 'power';
          },
          onReverseComplete: () => {
            state.tier = 'none';
          },
        })
        .fromTo('.tier-power', { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.5 }, '<0.15')
        .to('.tier-power', { autoAlpha: 0, y: -36, duration: 0.5 }, '+=0.85')
        // 3. Compute tier: rise to valve-01 & vapor-01..03 as vapor condenses into the cloud
        .to(state, {
          camTheta: 0.42,
          camPhi: 1.48,
          camRadius: 8.2,
          camTargetY: -0.15,
          powerFlow: 0,
          vaporCloud: 1,
          duration: 1.25,
          onStart: () => {
            state.tier = 'compute';
          },
          onReverseComplete: () => {
            state.tier = 'power';
          },
        })
        .fromTo('.tier-compute', { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.5 }, '<0.2')
        .to('.tier-compute', { autoAlpha: 0, y: -36, duration: 0.5 }, '+=0.95')
        // 4a. Network tier (part 1): frame front switches & router as front patch cables plug in
        .to(state, {
          camTheta: -0.24,
          camPhi: 1.42,
          camRadius: 7.4,
          camTargetY: 2.2,
          vaporCloud: 0,
          networkWiring: 0.42,
          duration: 0.9,
          onStart: () => {
            state.tier = 'network';
          },
          onReverseComplete: () => {
            state.tier = 'compute';
          },
        })
        .fromTo('.tier-network', { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.5 }, '<0.15')
        // 4b. Network tier (part 2): smooth circular orbit around the left side of the rack to the rear server NIC wiring
        .to(state, {
          camTheta: -2.42,
          camPhi: 1.45,
          camRadius: 8.2,
          camTargetY: 0.55,
          networkWiring: 1,
          duration: 1.35,
        })
        .to('.tier-network', { autoAlpha: 0, y: -36, duration: 0.5 }, '+=0.55')
        // 5. Pull back to wide rear 3/4 view
        .to(state, {
          camTheta: -2.85,
          camPhi: 1.48,
          camRadius: 13.2,
          camTargetY: -0.1,
          dim: 0,
          networkWiring: 0,
          duration: 1,
          onStart: () => {
            state.tier = 'none';
          },
          onReverseComplete: () => {
            state.tier = 'network';
          },
        });
    });

    return () => {
      mm.revert();
    };
  }, []);

  return (
    <section
      ref={stageRef}
      aria-label="CE Cloud 3D Rack Showcase and Infrastructure Tour"
      className="relative md:h-screen md:overflow-hidden bg-white"
    >
      {/* Top-Left Brand Logo */}
      <div className="px-6 pt-6 md:p-0 md:absolute md:top-8 md:left-12 lg:left-24 z-10 pointer-events-none">
        <img
          src="/brand/ce-cloud-platform-logo.svg"
          alt="CE Cloud Platform"
          className="h-12 sm:h-16 md:h-20 w-auto object-contain"
        />
      </div>

      {/* 3D Rack Canvas */}
      <div className="rack-canvas-wrap h-[380px] sm:h-[440px] md:h-full md:absolute md:inset-y-0 md:right-0 md:w-[58%] lg:w-[62%]">
        <Suspense
          fallback={
            <div
              className="flex h-full w-full items-center justify-center bg-white text-sm text-gray-400"
              data-testid="rack-suspense-loading"
            >
              Loading 3D rack...
            </div>
          }
        >
          <LazyRackViewer3D stateRef={stateRef} />
        </Suspense>
      </div>

      {/* Stacked Text Layers */}
      <div className="relative md:grid md:h-full md:place-items-center md:justify-items-start px-6 py-8 md:py-0 md:pl-12 lg:pl-24 md:w-[44%] lg:w-[46%] pointer-events-none space-y-10 md:space-y-0">
        {/* Hero Layer */}
        <header className="layer hero md:[grid-area:1/1] flex flex-col items-center text-center space-y-4 pointer-events-auto">
          <h1 className="hero-title font-semibold text-gray-900">{HERO.title}</h1>
          <p className="text-lg sm:text-xl text-gray-600 leading-relaxed max-w-md mx-auto">
            {HERO.subtitle}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="/guides/quick-start/"
              className="inline-flex items-center gap-2 rounded-full bg-[#f6871f] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600"
            >
              <span>Quick start</span>
              <span aria-hidden="true">→</span>
            </a>
            <a
              href="https://cloud.ce.kmitl.ac.th"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-900 shadow-sm transition-colors hover:border-orange-400 hover:text-orange-600"
            >
              <span>Console</span>
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 3h6v6" />
                <path d="M10 14 21 3" />
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              </svg>
            </a>
          </div>
          <div className="hero-scroll-cue hidden md:flex justify-center pt-4" aria-hidden="true">
            <svg
              className="hero-scroll-arrow w-6 h-6 text-orange-500"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 5v14" />
              <path d="m19 12-7 7-7-7" />
            </svg>
          </div>
        </header>

        {/* Infrastructure Tier Layers */}
        {TIERS.map((tier) => (
          <div
            key={tier.id}
            className={`layer tier-${tier.id} md:[grid-area:1/1] space-y-4 pointer-events-auto`}
          >
            <p className="font-mono text-xs uppercase tracking-widest text-gray-400">
              {tier.label}
            </p>
            <h2 className="section-title font-semibold text-gray-900">{tier.headline}</h2>
            <p className="text-base text-gray-600 leading-relaxed max-w-md">{tier.description}</p>
            <p className="font-mono text-xs sm:text-sm text-gray-500 leading-relaxed">
              {tier.devices.map((d) => d.name).join(' · ')}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
