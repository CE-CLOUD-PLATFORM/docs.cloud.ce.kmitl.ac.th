import { RACK_EQUIPMENT } from '../data/equipment';
import { STORY_CHAPTERS } from '../data/story';

export const HERO = {
  eyebrow: 'NaCl Laboratory · KMITL',
  title: 'CE Cloud Platform',
  subtitle: 'Self-service cloud computing for CE students.',
};

export const TIERS = [
  {
    id: 'power' as const,
    label: 'Power',
    headline: 'Protected from the ground up.',
    description:
      'A SYNDOME UPS and external battery pack sit at the base, keeping the rack online through power drops. Making sure your data is always safe.',
    devices: RACK_EQUIPMENT.filter((d) => d.category === 'power'),
  },
  {
    id: 'compute' as const,
    label: 'Compute',
    headline: 'Powerful and ready for anything.',
    description:
      'Orchestrated by valve-01 and three dedicated vapor nodes armed with AMD EPYC 9124  processors and DDR5 memory are built to crush your most demanding workloads.',
    devices: RACK_EQUIPMENT.filter((d) => d.category === 'compute'),
  },
  {
    id: 'network' as const,
    label: 'Network',
    headline: 'Zero bottleneck.',
    description:
      'Redundant 25GbE high-speed switches keep internal cluster traffic moving at top speed, letting your network-intensive applications fly.',
    devices: RACK_EQUIPMENT.filter((d) => d.category === 'routing' || d.category === 'switching'),
  },
];

export const STATS = [
  { value: 192, suffix: '', label: 'vCPUs' },
  { value: 768, suffix: 'GB', label: 'DDR5 Memory' },
  { value: 21.6, suffix: 'TB', label: 'Storage capacity (raw)' },
  { value: 25, suffix: 'GbE', label: 'Internal network speed' },
];

export const CHAPTERS = STORY_CHAPTERS;
