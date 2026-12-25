import type { ContentCategory, Episode, Season, Series } from '@/types/catalog';
import {
  createBackdropArt,
  createPosterArt,
  createThumbnailArt,
  type ArtMotif,
} from './artwork';

interface RawEpisodeSpec {
  id: string;
  episodeNumber: number;
  title: string;
  description: string;
  durationSeconds: number;
  watchedSeconds?: number;
  releaseDate: string;
  isNew?: boolean;
  contentRating?: string;
}

interface RawSeasonSpec {
  number: number;
  title: string;
  year: number;
  episodes: RawEpisodeSpec[];
}

interface RawSeriesSpec {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: ContentCategory;
  categoryLabel: string;
  accentColor: string;
  secondaryColor: string;
  motif: ArtMotif;
  yearRange: string;
  seasonCount: number;
  episodeCount: number;
  badge?: string;
  cast: string[];
  seasons: RawSeasonSpec[];
}

function buildSeries(spec: RawSeriesSpec): Series {
  const seasons: Season[] = spec.seasons.map((seasonSpec) => {
    const episodes: Episode[] = seasonSpec.episodes.map((ep) => ({
      id: ep.id,
      seriesSlug: spec.slug,
      seriesTitle: spec.title,
      seasonNumber: seasonSpec.number,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      description: ep.description,
      durationSeconds: ep.durationSeconds,
      watchedSeconds: ep.watchedSeconds ?? 0,
      releaseDate: ep.releaseDate,
      thumbnailUrl: createThumbnailArt({
        seriesTitle: spec.title,
        episodeTitle: ep.title,
        seasonNumber: seasonSpec.number,
        episodeNumber: ep.episodeNumber,
        accentColor: spec.accentColor,
        secondaryColor: spec.secondaryColor,
        motif: spec.motif,
        seed: seasonSpec.number * 11 + ep.episodeNumber * 3,
      }),
      dropoutUrl: `https://www.dropout.tv/${spec.slug}/season:${seasonSpec.number}/videos/${ep.id}`,
      isNew: ep.isNew,
      contentRating: ep.contentRating ?? 'TV-14',
    }));

    return {
      number: seasonSpec.number,
      title: seasonSpec.title,
      year: seasonSpec.year,
      episodes,
    };
  });

  return {
    slug: spec.slug,
    title: spec.title,
    tagline: spec.tagline,
    description: spec.description,
    category: spec.category,
    categoryLabel: spec.categoryLabel,
    accentColor: spec.accentColor,
    secondaryColor: spec.secondaryColor,
    yearRange: spec.yearRange,
    seasonCount: spec.seasonCount,
    episodeCount: spec.episodeCount,
    posterUrl: createPosterArt({
      title: spec.title,
      subtitle: spec.tagline,
      categoryLabel: spec.categoryLabel,
      accentColor: spec.accentColor,
      secondaryColor: spec.secondaryColor,
      motif: spec.motif,
      badge: spec.badge,
    }),
    backdropUrl: createBackdropArt({
      title: spec.title,
      tagline: spec.tagline,
      accentColor: spec.accentColor,
      secondaryColor: spec.secondaryColor,
      motif: spec.motif,
    }),
    badge: spec.badge,
    cast: spec.cast,
    seasons,
  };
}

const RAW_SERIES_SPECS: RawSeriesSpec[] = [
  {
    slug: 'game-changer',
    title: 'Game Changer',
    tagline: 'The only game show where the game changes every show.',
    description:
      'Host Sam Reich puts three unsuspecting comedians behind the podiums for a brand-new game whose rules they must figure out on the fly—from secret sabotage and escape rooms to improvised musicals and mind-bending loops.',
    category: 'game-show',
    categoryLabel: 'Game Show',
    accentColor: '#FEE402',
    secondaryColor: '#FF6B1A',
    motif: 'stage-lights',
    yearRange: '2019–Present',
    seasonCount: 6,
    episodeCount: 52,
    badge: 'New Episodes',
    cast: [
      'Sam Reich',
      'Brennan Lee Mulligan',
      'Lou Wilson',
      'Jacob Wysocki',
      'Vic Michaelis',
      'Ally Beardsley',
    ],
    seasons: [
      {
        number: 5,
        title: 'Season 5',
        year: 2023,
        episodes: [
          {
            id: 'sam-says-2',
            episodeNumber: 1,
            title: 'Sam Says 2',
            description:
              'Jacob Wysocki, Ally Beardsley, and Zac Oyama face an escalated gauntlet of Sam Reich trick prompts where a single slip costs the whole board.',
            durationSeconds: 2140,
            releaseDate: '2023-11-20',
            contentRating: 'TV-14',
          },
          {
            id: 'karaoke-night',
            episodeNumber: 2,
            title: 'Karaoke Night',
            description:
              'Ross Bryant, Wayne Brady, and Rashawn Nadine Scott step onto the studio stage to belt completely improvised songs on absurd karaoke themes.',
            durationSeconds: 2320,
            releaseDate: '2023-12-04',
            contentRating: 'TV-14',
          },
          {
            id: 'escape-the-greenroom',
            episodeNumber: 3,
            title: 'Escape the Greenroom',
            description:
              'Brennan Lee Mulligan, Lou Wilson, and Siobhan Thompson arrive expecting a normal taping—until Sam locks the studio doors and turns the set into a timed puzzle box.',
            durationSeconds: 2490,
            releaseDate: '2023-12-18',
            contentRating: 'TV-14',
          },
        ],
      },
      {
        number: 6,
        title: 'Season 6',
        year: 2024,
        episodes: [
          {
            id: 'second-place',
            episodeNumber: 1,
            title: 'Second Place',
            description:
              'Brennan Lee Mulligan, Oscar Montoya, and Ally Beardsley discover that winning is losing in a devilishly calibrated battle for dead-center mediocrity.',
            durationSeconds: 2280,
            watchedSeconds: 1185,
            releaseDate: '2024-02-12',
            contentRating: 'TV-14',
          },
          {
            id: 'bingo',
            episodeNumber: 2,
            title: 'Bingo',
            description:
              'What looks like a relaxed game of studio bingo spirals into a multi-layered Russian nesting doll of hidden control rooms and secret players.',
            durationSeconds: 2410,
            releaseDate: '2024-03-11',
            contentRating: 'TV-14',
          },
          {
            id: 'deja-vu',
            episodeNumber: 3,
            title: 'Deja Vu',
            description:
              'Siobhan Thompson, Mike Trapp, and Ify Nwadiwe get trapped in a time-looping taping where every repeat reveals fresh clues and escalating chaos.',
            durationSeconds: 2640,
            releaseDate: '2025-02-10',
            isNew: true,
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
  {
    slug: 'dimension-20',
    title: 'Dimension 20',
    tagline: 'Roll for initiative in handcrafted tabletop comedy epics.',
    description:
      'Game Master Brennan Lee Mulligan and the Intrepid Heroes blend cinematic miniature battles, heartfelt storytelling, and off-the-rails comedy across wildly original actual-play campaigns.',
    category: 'actual-play',
    categoryLabel: 'Actual Play',
    accentColor: '#9B5CFF',
    secondaryColor: '#FFD166',
    motif: 'd20-cosmos',
    yearRange: '2018–Present',
    seasonCount: 22,
    episodeCount: 240,
    badge: 'Fan Favorite',
    cast: [
      'Brennan Lee Mulligan',
      'Emily Axford',
      'Brian Murphy',
      'Siobhan Thompson',
      'Lou Wilson',
      'Ally Beardsley',
      'Zac Oyama',
    ],
    seasons: [
      {
        number: 21,
        title: 'Fantasy High: Junior Year',
        year: 2024,
        episodes: [
          {
            id: 'summer-breakdown',
            episodeNumber: 1,
            title: 'Summer Breakdown',
            description:
              'The Bad Kids barrel out of a chaotic summer quest straight into the academic nightmare of junior year at Aguefort Adventuring Academy.',
            durationSeconds: 6720,
            watchedSeconds: 3420,
            releaseDate: '2024-01-10',
            contentRating: 'TV-MA',
          },
          {
            id: 'the-bad-kids-return',
            episodeNumber: 2,
            title: 'The Bad Kids Return',
            description:
              'Club fairs, impossible course loads, and a mysterious divine mystery force the party to split their focus between grades and survival.',
            durationSeconds: 6180,
            releaseDate: '2024-01-17',
            contentRating: 'TV-MA',
          },
          {
            id: 'frenzy-at-aguefort',
            episodeNumber: 3,
            title: 'Frenzy at Aguefort',
            description:
              'An extracurricular clash erupts on campus grounds, pushing the Intrepid Heroes into a high-stakes tactical showdown.',
            durationSeconds: 7080,
            releaseDate: '2024-01-24',
            contentRating: 'TV-MA',
          },
          {
            id: 'the-mall-of-madness',
            episodeNumber: 4,
            title: 'The Mall of Madness',
            description:
              'A late-night supply run at the Elmville shopping center spirals into an ambush packed with cursed retail bargains and wild magic.',
            durationSeconds: 6360,
            releaseDate: '2024-01-31',
            contentRating: 'TV-MA',
          },
        ],
      },
      {
        number: 22,
        title: 'Never Stop Blowing Up',
        year: 2024,
        episodes: [
          {
            id: 'video-store-showdown',
            episodeNumber: 1,
            title: 'Video Store Showdown',
            description:
              'A crew of lovable video-store misfits gets sucked into an explosive 1980s action VHS tape where every roll escalates to maximum velocity.',
            durationSeconds: 5880,
            releaseDate: '2024-06-26',
            contentRating: 'TV-MA',
          },
          {
            id: 'max-velocity',
            episodeNumber: 2,
            title: 'Max Velocity',
            description:
              'High-speed highway stunts, exploding dice pools, and wildly improbable aliases collide as the squad hunts down the golden MacGuffin.',
            durationSeconds: 6420,
            releaseDate: '2024-07-03',
            contentRating: 'TV-MA',
          },
          {
            id: 'action-hero-meltdown',
            episodeNumber: 3,
            title: 'Action Hero Meltdown',
            description:
              'With the blockbuster climax ticking down to zero, the party unleashes impossible stunt combos across a collapsing neon skyscraper.',
            durationSeconds: 6600,
            releaseDate: '2025-02-11',
            isNew: true,
            contentRating: 'TV-MA',
          },
        ],
      },
    ],
  },
  {
    slug: 'make-some-noise',
    title: 'Make Some Noise',
    tagline: 'Rapid-fire improv prompts, vocal wizardry, and zero script.',
    description:
      'Born out of the beloved Game Changer Noise Boys episodes, host Sam Reich throws escalating solo, duo, and trio prompts at elite improvisers competing for the coveted Golden Ear.',
    category: 'improv',
    categoryLabel: 'Improv',
    accentColor: '#FF2E97',
    secondaryColor: '#FEE402',
    motif: 'sound-waves',
    yearRange: '2022–Present',
    seasonCount: 3,
    episodeCount: 44,
    badge: 'Top Improv',
    cast: [
      'Sam Reich',
      'Josh Ruben',
      'Zac Oyama',
      'Brennan Lee Mulligan',
      'Anna Garcia',
      'Ross Bryant',
    ],
    seasons: [
      {
        number: 2,
        title: 'Season 2',
        year: 2023,
        episodes: [
          {
            id: '100000-batmans',
            episodeNumber: 1,
            title: '100,000 Batmans',
            description:
              'Josh Ruben, Zac Oyama, and Brennan Lee Mulligan reunite for an onslaught of raspy vigilantes, cursed seagulls, and hyper-specific customer service calls.',
            durationSeconds: 1920,
            releaseDate: '2023-06-05',
            contentRating: 'TV-14',
          },
          {
            id: 'a-villains-monologue',
            episodeNumber: 2,
            title: "A Villain's Monologue",
            description:
              'Ross Bryant, Anna Garcia, and Jacob Wysocki lean into theatrical villainy, haunted appliances, and unhinged radio bumpers.',
            durationSeconds: 2040,
            releaseDate: '2023-06-19',
            contentRating: 'TV-14',
          },
        ],
      },
      {
        number: 3,
        title: 'Season 3',
        year: 2024,
        episodes: [
          {
            id: 'the-noise-boys-return',
            episodeNumber: 1,
            title: 'The Noise Boys Return',
            description:
              'The original trio returns with fresh minigames, lightning-round impressions, and an unforgettable medieval courtroom tangent.',
            durationSeconds: 1980,
            watchedSeconds: 840,
            releaseDate: '2024-06-24',
            contentRating: 'TV-14',
          },
          {
            id: 'musical-chaos',
            episodeNumber: 2,
            title: 'Musical Chaos',
            description:
              'Jiavani, Ross Bryant, and Rachel Bloom spin spontaneous Broadway showstoppers out of mundane everyday annoyances.',
            durationSeconds: 2110,
            releaseDate: '2024-07-08',
            contentRating: 'TV-14',
          },
          {
            id: 'a-very-specific-impression',
            episodeNumber: 3,
            title: 'A Very Specific Impression',
            description:
              'Lisa Gilroy, Vic Michaelis, and Jacob Wysocki push the studio acoustics to their limit in a wildly physical three-way prompt battle.',
            durationSeconds: 2050,
            releaseDate: '2025-02-07',
            isNew: true,
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
  {
    slug: 'very-important-people',
    title: 'Very Important People',
    tagline: 'Wild prosthetic transformations. Completely unscripted interviews.',
    description:
      'Host Vic Michaelis sits down for sincere, deadpan talk-show interviews with comedians who have just seen their elaborate hair, makeup, and wardrobe transformations for the very first time.',
    category: 'improv',
    categoryLabel: 'Improv',
    accentColor: '#00E5FF',
    secondaryColor: '#FF3B9A',
    motif: 'neon-lounge',
    yearRange: '2023–Present',
    seasonCount: 2,
    episodeCount: 24,
    badge: 'New Season',
    cast: [
      'Vic Michaelis',
      'Anna Garcia',
      'Lisa Gilroy',
      'Zac Oyama',
      'Jacob Wysocki',
      'Brennan Lee Mulligan',
    ],
    seasons: [
      {
        number: 1,
        title: 'Season 1',
        year: 2023,
        episodes: [
          {
            id: 'princess-emily',
            episodeNumber: 1,
            title: 'Princess Emily',
            description:
              'Anna Garcia transforms into a fiercely confident, hilariously sheltered royal heir ready to spill palace tea on Vic’s studio couch.',
            durationSeconds: 1480,
            releaseDate: '2023-12-15',
            contentRating: 'TV-14',
          },
          {
            id: 'tommy-shriggly',
            episodeNumber: 2,
            title: 'Tommy Shriggly',
            description:
              'Zac Oyama arrives as an impossibly intense motivational coach with a questionable military backstory and a jar of protein powder.',
            durationSeconds: 1560,
            releaseDate: '2024-01-12',
            contentRating: 'TV-14',
          },
        ],
      },
      {
        number: 2,
        title: 'Season 2',
        year: 2024,
        episodes: [
          {
            id: 'zeke-aaron-mckinley',
            episodeNumber: 1,
            title: 'Zeke Aaron McKinley',
            description:
              'Anna Garcia returns as a literal boy-turned-rock trying to navigate adolescence, friendship, and geology.',
            durationSeconds: 1620,
            releaseDate: '2024-11-07',
            contentRating: 'TV-14',
          },
          {
            id: 'the-stepping-stones',
            episodeNumber: 2,
            title: 'The Stepping Stones',
            description:
              'Two rival 1970s variety-show legends reunite on set for a chaotic, glittering interview that Vic can barely contain.',
            durationSeconds: 1710,
            releaseDate: '2025-02-12',
            isNew: true,
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
  {
    slug: 'um-actually',
    title: 'Um, Actually',
    tagline: 'Pedantic nerd trivia where every nitpick counts.',
    description:
      'Contestants buzz in to spot the deliberate errors hidden inside statements about sci-fi, anime, gaming, fantasy, and cult pop culture—just remember to start your answer with "Um, actually..."',
    category: 'game-show',
    categoryLabel: 'Game Show',
    accentColor: '#FF384C',
    secondaryColor: '#FEE402',
    motif: 'trivia-buzzer',
    yearRange: '2018–Present',
    seasonCount: 9,
    episodeCount: 156,
    cast: [
      'Ify Nwadiwe',
      'Brian David Gilbert',
      'Mike Trapp',
      'Brennan Lee Mulligan',
      'Amy Vorpahl',
    ],
    seasons: [
      {
        number: 8,
        title: 'Season 8',
        year: 2023,
        episodes: [
          {
            id: 'scifi-classics-deep-cuts',
            episodeNumber: 1,
            title: 'Sci-Fi Classics & Deep Cuts',
            description:
              'Starship registries, cyberpunk timelines, and obscure creature lore get put under the microscope in a high-scoring buzzer duel.',
            durationSeconds: 2190,
            releaseDate: '2023-08-18',
            contentRating: 'TV-14',
          },
          {
            id: 'anime-tabletop-lore',
            episodeNumber: 2,
            title: 'Anime & Tabletop Lore',
            description:
              'Three superfans clash over mecha specifications, spell-slot rules, and legendary shiny-question gauntlets.',
            durationSeconds: 2260,
            releaseDate: '2023-09-01',
            contentRating: 'TV-14',
          },
        ],
      },
      {
        number: 9,
        title: 'Season 9',
        year: 2024,
        episodes: [
          {
            id: 'new-host-fresh-pedantry',
            episodeNumber: 1,
            title: 'New Host, Fresh Pedantry',
            description:
              'Ify Nwadiwe takes the host podium alongside fact-checker Brian David Gilbert for a celebratory season premiere stacked with deep-cut traps.',
            durationSeconds: 2340,
            releaseDate: '2024-02-20',
            contentRating: 'TV-14',
          },
          {
            id: '90s-video-game-bosses',
            episodeNumber: 2,
            title: '90s Video Game Bosses',
            description:
              'Cartridge-era cheat codes, pixel-art boss patterns, and handheld spin-offs spark fierce buzzer rivalries on the studio couch.',
            durationSeconds: 2210,
            releaseDate: '2024-03-05',
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
  {
    slug: 'smartypants',
    title: 'Smartypants',
    tagline: 'Absurd PowerPoint presentations delivered with total conviction.',
    description:
      'Presided over by society chair Rekha Shankar, a rotating salon of comedians takes the lecture podium to defend wildly niche theses—complete with charts, slides, and fiery Q&A.',
    category: 'talk-show',
    categoryLabel: 'Talk Show',
    accentColor: '#10D98C',
    secondaryColor: '#FEE402',
    motif: 'lecture-podium',
    yearRange: '2024–Present',
    seasonCount: 2,
    episodeCount: 18,
    badge: 'Dropout Original',
    cast: [
      'Rekha Shankar',
      'Paul Robalino',
      'Tao Yang',
      'Katie Marovitch',
      "Grant O'Brien",
      'Demi Adejuyigbe',
    ],
    seasons: [
      {
        number: 1,
        title: 'Season 1',
        year: 2024,
        episodes: [
          {
            id: 'vegetables-charcuterie-spworm',
            episodeNumber: 1,
            title: 'Vegetables, Charcuterie & Spworm',
            description:
              'The Smartypants Society opens its doors with impassioned slide decks arguing culinary heresy and biological design upgrades.',
            durationSeconds: 1860,
            watchedSeconds: 615,
            releaseDate: '2024-04-25',
            contentRating: 'TV-14',
          },
          {
            id: 'the-cookout-and-wrestling',
            episodeNumber: 2,
            title: 'The Cookout & Wrestling',
            description:
              'Demographic invitations, pro-wrestling storytelling theory, and meticulously researched bar charts ignite the lecture hall.',
            durationSeconds: 1940,
            releaseDate: '2024-05-09',
            contentRating: 'TV-14',
          },
          {
            id: 'cryptids-conspiracy-theories',
            episodeNumber: 3,
            title: 'Cryptids & Conspiracy Theories',
            description:
              'Presenters make airtight academic cases for fictional monster etiquette and everyday mysteries nobody asked to solve.',
            durationSeconds: 1890,
            releaseDate: '2024-05-23',
            contentRating: 'TV-14',
          },
        ],
      },
      {
        number: 2,
        title: 'Season 2',
        year: 2025,
        episodes: [
          {
            id: 'no-thank-you-the-ocean',
            episodeNumber: 1,
            title: 'No Thank You, The Ocean',
            description:
              'A fresh semester of unhinged slide transitions tackles deep-sea skepticism, cinema snack engineering, and historical petty feuds.',
            durationSeconds: 1980,
            releaseDate: '2025-01-23',
            contentRating: 'TV-14',
          },
          {
            id: 'societys-boldest-takes',
            episodeNumber: 2,
            title: "Society's Boldest Takes",
            description:
              'Three fearless presenters unveil over-engineered diagrams and challenge the salon to rethink everything they know.',
            durationSeconds: 2020,
            releaseDate: '2025-02-09',
            isNew: true,
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
  {
    slug: 'gastronauts',
    title: 'Gastronauts',
    tagline: 'Pro chefs take on gloriously unhinged comedy cooking prompts.',
    description:
      'Host Jordan Myrick invites three Dropout comedians to invent ridiculous culinary challenges—then watches real professional chefs race the clock to plate the impossible.',
    category: 'cooking',
    categoryLabel: 'Cooking',
    accentColor: '#FF5D3B',
    secondaryColor: '#FEE402',
    motif: 'kitchen-flame',
    yearRange: '2024–Present',
    seasonCount: 1,
    episodeCount: 6,
    badge: 'New Series',
    cast: [
      'Jordan Myrick',
      'Lily Du',
      "Grant O'Brien",
      'Brennan Lee Mulligan',
      'Ify Nwadiwe',
    ],
    seasons: [
      {
        number: 1,
        title: 'Season 1',
        year: 2024,
        episodes: [
          {
            id: 'the-heaviest-piece-of-butter',
            episodeNumber: 1,
            title: 'The Heaviest Piece of Butter',
            description:
              'Brennan Lee Mulligan, Lily Du, and Grant O’Brien dream up three decadent, gravity-defying briefs that push the kitchen to its limits.',
            durationSeconds: 2160,
            releaseDate: '2024-10-11',
            contentRating: 'TV-14',
          },
          {
            id: 'breakfast-from-another-dimension',
            episodeNumber: 2,
            title: 'Breakfast From Another Dimension',
            description:
              'Chefs scramble to invent an extraterrestrial brunch, an ultra-crunchy comfort plate, and a dessert with cinematic drama.',
            durationSeconds: 2240,
            releaseDate: '2024-10-25',
            contentRating: 'TV-14',
          },
          {
            id: 'midnight-snack-showdown',
            episodeNumber: 3,
            title: 'Midnight Snack Showdown',
            description:
              'Late-night cravings go haute cuisine as chefs battle over crispy textures, bold sauces, and the coveted golden sun-and-moon trophy.',
            durationSeconds: 2290,
            releaseDate: '2025-02-14',
            isNew: true,
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
  {
    slug: 'breaking-news',
    title: 'Breaking News',
    tagline: 'Four anchors. One brutal teleprompter. Zero laughing allowed.',
    description:
      'Cast members sit behind the No Laugh Newsroom desk reading scripts they have never seen before—packed with humiliating personal trivia, tongue twisters, and absurd breaking bulletins.',
    category: 'comedy',
    categoryLabel: 'Comedy',
    accentColor: '#E6263D',
    secondaryColor: '#FEE402',
    motif: 'news-ticker',
    yearRange: '2018–Present',
    seasonCount: 6,
    episodeCount: 84,
    cast: [
      'Amy Vorpahl',
      "Grant O'Brien",
      'Katie Marovitch',
      'Sam Reich',
      'Raphael Chestang',
      'Lily Du',
    ],
    seasons: [
      {
        number: 5,
        title: 'Season 5',
        year: 2023,
        episodes: [
          {
            id: 'true-facts-about-grant',
            episodeNumber: 1,
            title: "True Facts About Grant Anthony O'Brien",
            description:
              'The desk turns into a merciless roast as the teleprompter unveils an escalating sequence of jaw-dropping true confessions.',
            durationSeconds: 780,
            releaseDate: '2023-07-11',
            contentRating: 'TV-MA',
          },
          {
            id: 'the-tornado-of-nonsense',
            episodeNumber: 2,
            title: 'The Tornado of Nonsense',
            description:
              'Amy Vorpahl battles an impossible weather forecast loaded with escalating puns and studio-floor distractions.',
            durationSeconds: 690,
            releaseDate: '2023-07-25',
            contentRating: 'TV-14',
          },
        ],
      },
      {
        number: 6,
        title: 'Season 6',
        year: 2024,
        episodes: [
          {
            id: 'dropout-america-special-report',
            episodeNumber: 1,
            title: 'Dropout America Special Report',
            description:
              'A pompous anchor desk delivers an aggressively patriotic satire of corporate newsroom bravado.',
            durationSeconds: 840,
            releaseDate: '2024-05-14',
            contentRating: 'TV-14',
          },
          {
            id: 'no-laugh-newsroom-live-wire',
            episodeNumber: 2,
            title: 'No Laugh Newsroom: Live Wire',
            description:
              'Rapid-fire field reports, baffling graphics, and ruthless penalty counters push every anchor to the brink.',
            durationSeconds: 760,
            releaseDate: '2024-06-04',
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
  {
    slug: 'play-it-by-ear',
    title: 'Play It By Ear',
    tagline: 'Full-scale Broadway musicals invented live on the spot.',
    description:
      'Host Mano Agapion throws surprise musical prompts at Jess McKenna, Zach Reino, and a live studio band, conjuring complete songs, choreography, and reprises out of thin air.',
    category: 'improv',
    categoryLabel: 'Musical Improv',
    accentColor: '#5C6BFF',
    secondaryColor: '#FFD166',
    motif: 'musical-board',
    yearRange: '2022–2023',
    seasonCount: 2,
    episodeCount: 20,
    cast: [
      'Mano Agapion',
      'Jess McKenna',
      'Zach Reino',
      'Scott Passarella',
      'Ross Bryant',
      'Zeke Nicholson',
    ],
    seasons: [
      {
        number: 1,
        title: 'Season 1',
        year: 2022,
        episodes: [
          {
            id: 'whimsy-on-wheels',
            episodeNumber: 1,
            title: 'Whimsy on Wheels',
            description:
              'A sleepy small-town roller rink becomes the stage for a soaring, completely improvised musical about ambition and disco skates.',
            durationSeconds: 2640,
            releaseDate: '2022-09-13',
            contentRating: 'TV-14',
          },
          {
            id: 'mallapalooza',
            episodeNumber: 2,
            title: 'Mallapalooza',
            description:
              'Food-court rivalries and closing-time ballads collide in an infectious 1990s shopping-mall rock opera.',
            durationSeconds: 2580,
            releaseDate: '2022-09-27',
            contentRating: 'TV-14',
          },
          {
            id: 'bears-in-the-bandstand',
            episodeNumber: 3,
            title: 'Bears in the Bandstand',
            description:
              'A woodland jazz ensemble fights to keep its forest amphitheater open with brass hooks and spontaneous harmonies.',
            durationSeconds: 2710,
            releaseDate: '2022-10-11',
            contentRating: 'TV-14',
          },
        ],
      },
    ],
  },
];

export const MOCK_CATALOG: readonly Series[] = RAW_SERIES_SPECS.map(buildSeries);

export const DEFAULT_MY_LIST_SLUGS: readonly string[] = [
  'game-changer',
  'dimension-20',
  'make-some-noise',
];
