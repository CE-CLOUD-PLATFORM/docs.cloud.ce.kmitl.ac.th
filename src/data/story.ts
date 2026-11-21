export interface StoryChapter {
  number: string;
  kicker: string;
  title: string;
  body: string;
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    number: '01',
    kicker: 'Origins',
    title: 'The old cloud was great, but...',
    body: 'We had a OpenStack-based cloud platform for students, but it was not designed for self-service. Its features were limited, and it was difficult to maintain. We needed a new platform that was easy to use, powerful, and self-service.',
  },
  {
    number: '02',
    kicker: 'Redesign',
    title: 'A new cloud platform for students.',
    body: 'At NaCl, we explored different architectures and designs for a new cloud platform. We settled on Apache CloudStack, which is open-source, self-service, and easy to maintain.',
  },
  {
    number: '03',
    kicker: 'Today',
    title: 'Feels like a cloud.',
    body: 'We believe giving students a wonderful experience is important. The new CE Cloud Platform is designed to be easy to use, powerful, and self-service. We hope you enjoy using it as much as we enjoyed building it. ',
  },
];
