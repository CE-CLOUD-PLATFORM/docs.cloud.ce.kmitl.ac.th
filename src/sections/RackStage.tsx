import React, { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from '../story/gsap';
import { HERO, TIERS } from '../story/content';
import { createStageState, type StageState } from '../story/stageState';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const LazyRackViewer3D = React.lazy(() =>
  import('../components/RackViewer3D').then((m) => ({ default: m.RackViewer3D }))
);

export const RackStage: React.FC = () => {
  const stageRef = useRef<HTMLElement | null>(null);
  const stateRef = useRef<StageState>({
    ...createStageState(),
    // Default to fully built so mobile, reduced-motion, and SSR/tests see the complete rack
    build: 1,
    networkWiring: 1,
  });

  useIsomorphicLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof window === 'undefined' || !window.matchMedia) return;

    const mm = gsap.matchMedia(stage);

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
      const rackWrapEl = stage.querySelector<HTMLElement>('.rack-canvas-wrap');
      const getCenterOffsetX = (el: HTMLElement | null) =>
        el ? window.innerWidth / 2 - (el.offsetLeft + el.offsetWidth / 2) : 0;

      gsap.set('.rack-canvas-wrap', { autoAlpha: 0, scale: 0.96, x: 0 });
      gsap.set('.layer.hero', {
        autoAlpha: 1,
        y: 0,
        x: () => getCenterOffsetX(heroEl),
        scale: 1.06,
      });
      gsap.set('.hero-scroll-cue', { autoAlpha: 1, y: 0 });
      gsap.set(tierLayers, { autoAlpha: 0, y: 20 });

      const actLabels = gsap.utils.toArray<HTMLElement>('.rack-act', stage);
      const progressBar = stage.querySelector('.rack-story-progress');
      gsap.set('.rack-narrative', { autoAlpha: 1 });
      gsap.set(actLabels, { color: '#9ca3af' });
      gsap.set(progressBar, { scaleX: 0, transformOrigin: 'left center' });

      // Explicit beats make fast seeks and reverse scrolling resolve to the same story pose.
      const tl = gsap.timeline({
        defaults: { ease: 'power2.inOut' },
        onUpdate: () => {
          const time = tl.time();
          state.tier = time < 2.9 || time >= 14.1 ? 'none'
            : time < 5.2 ? 'power' : time < 7.8 ? 'compute' : 'network';
        },
        scrollTrigger: {
          trigger: stage,
          start: 'top top',
          end: '+=620%',
          pin: true,
          scrub: 1.35,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });

      // Build: a quiet arrival, then bottom-to-top installation.
      tl.addLabel('build', 0)
        .to('.hero-scroll-cue', { autoAlpha: 0, y: -8, duration: 0.4 }, 0)
        .to('.layer.hero', { x: 0, scale: 1, duration: 1.2, ease: 'power2.out' }, 0)
        .to('.rack-canvas-wrap', { autoAlpha: 1, scale: 1, duration: 1.1 }, 0.25)
        .to(state, { build: 1, camTheta: 0.3, camPhi: 1.48, camRadius: 13.4,
          camTargetY: -0.1, duration: 2.8, ease: 'none' }, 0.3)
        .to('.layer.hero', { autoAlpha: 0, y: -20, duration: 0.65 }, 2.6)
        // Power: follow the bus from the battery into the vertical rails.
        .addLabel('power', 2.9)
        .to(state, { camTheta: -0.36, camPhi: 1.58, camRadius: 6.4,
          camTargetY: -3.45, dim: 1, powerFlow: 1, duration: 1.35 }, 'power')
        .to('.tier-power', { autoAlpha: 1, y: 0, duration: 0.65 }, 'power+=0.45')
        .to('.tier-power', { autoAlpha: 0, y: -18, duration: 0.55 }, 4.9)
        // Compute: an unhurried rise, rail extension, then cloud condensation.
        .addLabel('compute', 5.2)
        .to(state, { camTheta: 0.42, camPhi: 1.48, camRadius: 8.2,
          camTargetY: -0.15, powerFlow: 0, duration: 1.45 }, 'compute')
        .to(state, { vaporCloud: 1, duration: 1.7 }, 'compute+=0.25')
        .to('.tier-compute', { autoAlpha: 1, y: 0, duration: 0.65 }, 'compute+=0.45')
        .to('.tier-compute', { autoAlpha: 0, y: -18, duration: 0.55 }, 7.5)
        // Network / front: hold the SFP28 and QSFP28 cages while the stack seats.
        .addLabel('network', 7.8)
        .to(state, { camTheta: -0.24, camPhi: 1.42, camRadius: 6.8,
          camTargetY: 2.2, vaporCloud: 0, duration: 1.3 }, 'network')
        .to(state, { networkWiring: 0.42, duration: 1.5, ease: 'none' }, 'network+=0.25')
        .to('.tier-network', { autoAlpha: 1, y: 0, duration: 0.65 }, 'network+=0.4')
        // Network / side channel: a continuous circular arc at a safe radius.
        .addLabel('side-channel', 10.3)
        .to(state, { camTheta: -1.5, camPhi: 1.46, camRadius: 7.4,
          camTargetY: 0.8, networkWiring: 0.72, duration: 1.15, ease: 'sine.in' }, 'side-channel')
        // Rear: finish the arc and move close enough to read the four NIC fabrics.
        .addLabel('rear-nics', 11.45)
        .to(state, { camTheta: -2.6, camPhi: 1.49, camRadius: 6.4,
          camTargetY: -0.15, networkWiring: 1, duration: 1.3, ease: 'sine.out' }, 'rear-nics')
        .to('.tier-network', { autoAlpha: 0, y: -18, duration: 0.6 }, 13.65)
        // Pullback: leave the complete wiring in place for the final wide portrait.
        .addLabel('full-rack', 14.1)
        .to(state, { camTheta: -2.7, camPhi: 1.48, camRadius: 16.0,
          camTargetY: -0.1, dim: 0, duration: 1.55 }, 'full-rack')
        .to('.rack-canvas-wrap', { x: () => getCenterOffsetX(rackWrapEl), duration: 1.55 }, 'full-rack')
        .to('.rack-narrative', { autoAlpha: 0, duration: 0.85 }, 'full-rack')
        .to({}, { duration: 0.5 });

      const storyDuration = tl.duration();
      tl.to(progressBar, { scaleX: 1, duration: storyDuration, ease: 'none' }, 0);
      const actTimes = [0, 2.9, 5.2, 7.8];
      actLabels.forEach((label, index) => {
        tl.to(label, { color: '#111827', duration: 0.45 }, actTimes[index]);
        if (index < actLabels.length - 1) {
          tl.to(label, { color: '#9ca3af', duration: 0.45 }, actTimes[index + 1]);
        }
      });

      return () => {
        Object.assign(state, createStageState(), { build: 1, networkWiring: 1 });
      };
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

      <div className="rack-narrative" aria-hidden="true">
        <div className="rack-acts">
          {['Build', 'Power', 'Compute', 'Network'].map((act) => (
            <span className="rack-act" key={act}>{act}</span>
          ))}
        </div>
        <div className="rack-story-track"><div className="rack-story-progress" /></div>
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
              href="/quick-start/"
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
          <div className="hero-scroll-cue hidden md:flex flex-col items-center gap-2 pt-4" aria-hidden="true">
            <span className="font-mono text-[11px] uppercase tracking-widest text-gray-400">
              Scroll to explore
            </span>
            <svg
              className="hero-scroll-arrow w-5 h-5 text-orange-500"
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
