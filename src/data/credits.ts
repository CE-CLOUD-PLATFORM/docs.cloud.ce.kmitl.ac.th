export const ADVISORS: string[] = [
  'Asst. Prof. Dr. Jirasak Sittigorn',
  'Dr. Parinya Ekparinya',
];

export interface BuiltByEntry {
  name: string;
  initials: string;
  avatarUrl?: string;
}

export const BUILT_BY: BuiltByEntry[] = [
  {
    name: 'Nutthawat Charoensiriphong',
    initials: 'NC',
    avatarUrl: '/authors/nutthawat.jpg',
  },
  {
    name: 'Paratpanu Pechsaman',
    initials: 'PP',
    avatarUrl: '/authors/paratpanu.png',
  },
  {
    name: 'Pipatpong Panpruake',
    initials: 'PP',
    avatarUrl: '/authors/pipatpong.png',
  },
];

export interface ThanksEntry {
  name: string;
  role: string;
}

export const SPECIAL_THANKS: ThanksEntry[] = [
  { name: 'Sirati Hiranthani', role: 'Active Directory and SSO integration' },
  { name: 'Nuttakit Limuthairat', role: 'Hardware and Infrastructure Support' },
  { name: 'คุณแบงค์', role: 'Network Administration Support' },
  { name: 'Nattida Nontaboot', role: 'Logo illustration' },
];

export const FELLOWS_THANKS = {
  title: 'NaCl Fellows',
  note: 'For helping clean and prepare the servers.',
};
