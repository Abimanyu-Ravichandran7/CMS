import type { Db } from './index';
import { affected } from './query';
import { cmsEntries } from './schema';
import type { SeedResult } from './seeders';
import type { Tx } from './types';

export interface SeedPlacementEntry {
  legacyId: string;
  name: string;
  role: string;
  company: string;
  tag: string;
  quote: string;
  image: string;
  templateStyle: 'poster' | 'framed';
  displayOrder: number;
}

export const INITIAL_PLACEMENTS: readonly SeedPlacementEntry[] = [
  {
    legacyId: 'seed:placement:01',
    name: 'Ms. Gowri Settu',
    role: 'Designer',
    company: '',
    tag: 'Design & UI/UX',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/01-gowri-settu.jpg',
    templateStyle: 'poster',
    displayOrder: 1,
  },
  {
    legacyId: 'seed:placement:02',
    name: 'Mr. Madhan Babu M',
    role: 'Analyst',
    company: '',
    tag: 'Data & Analytics',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/02-madhan-babu-m.jpg',
    templateStyle: 'poster',
    displayOrder: 2,
  },
  {
    legacyId: 'seed:placement:03',
    name: 'Ms. Dhanuja G T',
    role: 'Digital Marketer',
    company: '',
    tag: 'Digital Marketing',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/03-dhanuja-g-t.jpg',
    templateStyle: 'poster',
    displayOrder: 3,
  },
  {
    legacyId: 'seed:placement:04',
    name: 'Mrs. Shobana T',
    role: 'Designer',
    company: '',
    tag: 'Design & UI/UX',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/04-shobana-t.jpg',
    templateStyle: 'poster',
    displayOrder: 4,
  },
  {
    legacyId: 'seed:placement:05',
    name: 'Ms. Suwathi P',
    role: 'Developer',
    company: '',
    tag: 'Development',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/05-suwathi-p.jpg',
    templateStyle: 'poster',
    displayOrder: 5,
  },
  {
    legacyId: 'seed:placement:06',
    name: 'Mr. Yogeshwaran N',
    role: 'Data Analyst',
    company: '',
    tag: 'Data & Analytics',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/06-yogeshwaran-n.jpg',
    templateStyle: 'poster',
    displayOrder: 6,
  },
  {
    legacyId: 'seed:placement:07',
    name: 'Mrs. Rajalakshmi S',
    role: 'Data Analyst',
    company: '',
    tag: 'Data & Analytics',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/07-rajalakshmi-s.jpg',
    templateStyle: 'poster',
    displayOrder: 7,
  },
  {
    legacyId: 'seed:placement:08',
    name: 'Mr. Gowrisanker V',
    role: 'Fullstack Developer',
    company: '',
    tag: 'Development',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/08-gowrisanker-v.jpg',
    templateStyle: 'poster',
    displayOrder: 8,
  },
  {
    legacyId: 'seed:placement:09',
    name: 'Mr. Athithyan S',
    role: 'UI/UX Designer',
    company: '',
    tag: 'Design & UI/UX',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/09-athithyan-s.jpg',
    templateStyle: 'poster',
    displayOrder: 9,
  },
  {
    legacyId: 'seed:placement:10',
    name: 'Mr. Ramprasanth M',
    role: 'UI/UX Designer',
    company: '',
    tag: 'Design & UI/UX',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/10-ramprasanth-m.jpg',
    templateStyle: 'poster',
    displayOrder: 10,
  },
  {
    legacyId: 'seed:placement:11',
    name: 'Mr. Sebasteen Antoniraj',
    role: 'Operations Executive',
    company: '',
    tag: 'Operations & Research',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/11-sebasteen-antoniraj.jpg',
    templateStyle: 'poster',
    displayOrder: 11,
  },
  {
    legacyId: 'seed:placement:12',
    name: 'Mr. Bageetharan M',
    role: 'B-Tech IT (Final year)',
    company: 'Sri Ranganathar Institute of Engineering and Technology',
    tag: 'Development',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/12-bageetharan-m.jpg',
    templateStyle: 'poster',
    displayOrder: 12,
  },
  {
    legacyId: 'seed:placement:13',
    name: 'Mr. Jithesh Kumar K',
    role: 'Research Analyst',
    company: '',
    tag: 'Operations & Research',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/13-jithesh-kumar-k.jpg',
    templateStyle: 'poster',
    displayOrder: 13,
  },
  {
    legacyId: 'seed:placement:14',
    name: 'Mr. Sanjay C',
    role: 'Operations Executive',
    company: '',
    tag: 'Operations & Research',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/14-sanjay-c.jpg',
    templateStyle: 'poster',
    displayOrder: 14,
  },
  {
    legacyId: 'seed:placement:15',
    name: 'Mr. Robbinson',
    role: 'Digital Marketing Executive',
    company: '',
    tag: 'Digital Marketing',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/15-robbinson.jpg',
    templateStyle: 'poster',
    displayOrder: 15,
  },
  {
    legacyId: 'seed:placement:16',
    name: 'Dharshini Kalaignan',
    role: 'Market Research Analyst',
    company: '',
    tag: 'Operations & Research',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/16-dharshini-kalaignan.jpg',
    templateStyle: 'poster',
    displayOrder: 16,
  },
  {
    legacyId: 'seed:placement:17',
    name: 'Ms. Sathyapriya A',
    role: 'Junior Data Analyst',
    company: '',
    tag: 'Data & Analytics',
    quote: "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!",
    image: '/images/placements/17-sathyapriya-a.jpg',
    templateStyle: 'poster',
    displayOrder: 17,
  },
];

/** Idempotently seed the 17 QAROO placement showcase entries into `cms_entries`. */
export async function seedPlacements(database: Db | Tx): Promise<SeedResult> {
  let inserted = 0;
  for (const item of INITIAL_PLACEMENTS) {
    const result = await database
      .insert(cmsEntries)
      .values({
        collection: 'placement',
        slug: null,
        title: item.name,
        status: 'published',
        displayOrder: item.displayOrder,
        tag: item.tag,
        year: null,
        legacyId: item.legacyId,
        data: {
          name: item.name,
          role: item.role,
          company: item.company,
          tag: item.tag,
          quote: item.quote,
          image: item.image,
          templateStyle: item.templateStyle,
          displayOrder: item.displayOrder,
          status: 'published',
        },
      })
      .onConflictDoNothing({ target: cmsEntries.legacyId });
    inserted += affected(result);
  }
  return { name: 'cms_placements', inserted };
}
