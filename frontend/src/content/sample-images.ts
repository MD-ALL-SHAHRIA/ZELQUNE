/**
 * Sample photography until real product photos exist (owner's decision, step 1.4 redesign).
 * Room and service photos are from Unsplash under the Unsplash License (free for commercial use, no
 * attribution required; credited here anyway). Product photos uploaded through the admin
 * dashboard replace them automatically (the catalog's media always wins).
 * Shown with a "sample photo" note where they stand in for the product. Remove before launch.
 */
// Copies at most 2048 px wide in public/images/stock. They used to load from Unsplash at full size
// (20+ megapixels); resizing several at once ran the storefront out of memory in production.
const stock = (name: string) => `/images/stock/${name}.webp`;

export const SAMPLE = {
  // photo-1497219055242-93359eeed651
  craft: { src: stock('craft'), credit: 'Dominik Scythe (3cIvvzjE6Lk)' },
  // photo-1764760764956-fcb78be107a5
  bedroom: { src: stock('bedroom'), credit: 'Archee Lal (hkCXcR2mcds)' },
  // photo-1749871615234-98bff62995ba
  cafe: { src: stock('cafe'), credit: 'Kouji Tsuru (0i5clWZBit0)' },
  // photo-1621293954908-907159247fc8
  office: { src: stock('office'), credit: 'Frames For Your Heart (zSG-kd-L6vw)' },
  // photo-1756767236316-1e8196a67fd2
  pampas: { src: stock('pampas'), credit: 'Martin Baron (Ixl9zMwdmEs)' },
  // photo-1774200981075-a728eaaa3824
  homeHero: { src: stock('homeHero'), credit: 'Clay Banks (Hnec2oEbbxk)' },
  // photo-1747336754870-ca7b10cc75f5
  livingNeutral: { src: stock('livingNeutral'), credit: 'Luis J. Corniel (bJGBQj5cf6w)' },
  // photo-1772797583328-f83bc3f94f80
  livingShelves: { src: stock('livingShelves'), credit: 'Puscas Adryan (2cfj0Y5ch00)' },
  // photo-1722109997425-40f920848aed
  slats: { src: stock('slats'), credit: 'Maksim Shutov (YpK65tUQipg)' },
  // photo-1738666831048-fc9e53345692
  slatsWarm: { src: stock('slatsWarm'), credit: 'Declan Sun (MEUtre4hH3o)' },
  // photo-1752758059740-fd250168138e
  restaurant: { src: stock('restaurant'), credit: 'Declan Sun (UtbfBl-umcA)' },
  // photo-1744561249162-c597c1670032
  cafeLights: { src: stock('cafeLights'), credit: 'Raymond Yeung (Wzo_34cS5bA)' },
  // photo-1758448721205-8465cebc26af
  lobby: { src: stock('lobby'), credit: 'Aalo Lens (tUcVQwXsNck)' },
  // photo-1758448093806-88b2089068ab
  hotelLobby: { src: stock('hotelLobby'), credit: 'Aalo Lens (Ypv0MH4izf8)' },
  // photo-1689297651498-2395488aa1b0
  retail: { src: stock('retail'), credit: 'Markus Winkler (wd6xbwsjqpU)' },
  // photo-1773847521422-77ff84e29353
  dining: { src: stock('dining'), credit: 'Clay Banks (bcaFHquzu3M)' },
  // photo-1613977257363-707ba9348227
  villa: { src: stock('villa'), credit: 'John Fornander (Id7u0EkTjBE)' },
  // photo-1783125127143-d4e18726bab3
  modernHouse: { src: stock('modernHouse'), credit: 'Salvo Media (W7XqqixNnII)' },
  // photo-1758450062546-4629a717c5fc
  woodFacade: { src: stock('woodFacade'), credit: 'Fer Troulik (LID9JdOx22I)' },
  // photo-1608303588026-884930af2559
  plans: { src: stock('plans'), credit: 'Pedro Miranda (3QzMBrvCeyQ)' },
  // photo-1684497404598-6e844dff9cde
  structure: { src: stock('structure'), credit: 'unknown (4BTjXeMwcb8)' },
  // photo-1489514354504-1653aa90e34e
  rebar: { src: stock('rebar'), credit: 'Guilherme Cunha (4zwozQxDbD4)' },
  // Home hero slides 2–4 (premium, warm-lit; Unsplash License).
  // photo-1768144092684-c1a5dd6c7aad
  woodLounge: { src: stock('woodLounge'), credit: 'Unsplash (photo-1768144092684)' },
  // photo-1757359056339-22968344cce6
  duskHouse: { src: stock('duskHouse'), credit: 'Unsplash (photo-1757359056339)' },
  // photo-1624066969616-69b0b0301d4d
  archModel: { src: stock('archModel'), credit: 'Unsplash (photo-1624066969616)' },
  // photo-1758448500688-3ababa93fd67
  woodReception: {
    src: stock('woodReception'),
    credit: 'Aalo Lens (Unsplash, photo-1758448500688)',
  },
  // The owner's own product renders (frontend/public/images/samples), first choice wherever a
  // product is shown. `w`/`h`: the file's real size, so the hero
  // gallery shows each wall whole at its own proportions. The six shelf crops come from the owner's collection sheet.
  moonPanel: { src: '/images/samples/moon-bonsai-panel.webp', credit: 'Zelqune', w: 853, h: 1280 },
  curveShelf: {
    src: '/images/samples/curve-walnut-shelf.webp',
    credit: 'Zelqune',
    w: 853,
    h: 1280,
  },
  halfMoonPlanter: {
    src: '/images/samples/half-moon-planter.webp',
    credit: 'Zelqune',
    w: 853,
    h: 1280,
  },
  aurora: { src: '/images/samples/aurora.webp', credit: 'Zelqune', w: 400, h: 520 },
  zenith: { src: '/images/samples/zenith.webp', credit: 'Zelqune', w: 400, h: 520 },
  solace: { src: '/images/samples/solace.webp', credit: 'Zelqune', w: 402, h: 520 },
  nami: { src: '/images/samples/nami.webp', credit: 'Zelqune', w: 400, h: 470 },
  vela: { src: '/images/samples/vela.webp', credit: 'Zelqune', w: 400, h: 470 },
  terra: { src: '/images/samples/terra.webp', credit: 'Zelqune', w: 402, h: 470 },
} as const;

/** The owner's own product photos (public/images/own), used where a section is about the pieces. */
export const OWN_PHOTOS = {
  /** The same Ember Lamp on the same bedside table: off in daylight, lit in the evening. */
  emberDay: '/images/own/ember-day.webp',
  emberNight: '/images/own/ember-night.webp',
  arboraGlow: '/images/own/arbora-glow.webp',
  crescentPrint: '/images/own/crescent-print.webp',
} as const;

type SampleKey = keyof typeof SAMPLE;

/** Lookalike photos per product (by slug) until the real photos are uploaded. */
export const SAMPLE_PRODUCT_GALLERY: Record<string, SampleKey[]> = {
  'alo-arch-panel': ['terra', 'zenith', 'moonPanel'],
  'diamond-shelf-pair': ['aurora', 'vela', 'solace'],
  'wave-shelf': ['curveShelf', 'nami', 'aurora'],
  'half-moon-planter-light': ['halfMoonPlanter', 'vela', 'aurora'],
  'fluted-niche-panel': ['moonPanel', 'solace', 'terra'],
  'capsule-vase-light': ['zenith', 'terra', 'halfMoonPlanter'],
};

/** Photos for the interior design sectors (by space type). */
export const SAMPLE_SECTOR: Record<
  'HOME' | 'OFFICE' | 'RESTAURANT_CAFE' | 'HOTEL' | 'RETAIL',
  SampleKey[]
> = {
  HOME: ['livingNeutral', 'homeHero', 'bedroom'],
  OFFICE: ['office', 'lobby'],
  RESTAURANT_CAFE: ['cafeLights', 'restaurant', 'cafe'],
  HOTEL: ['hotelLobby', 'bedroom'],
  RETAIL: ['retail', 'slatsWarm'],
};

/**
 * Hero scenes: the owner's room renders widened to 2400×1350 (each photo's own wall continued
 * left and right; phones get a resized copy from the image optimizer). `position` keeps the piece in view on any screen.
 * Replace a file with a real wide room photo of the same name to upgrade a scene.
 */
export const HERO_SCENES = [
  {
    src: '/images/hero/moon-v2.webp',
    productSlug: 'fluted-niche-panel',
    position: '76% 50%',
    phonePosition: '95% 50%',
  },
  {
    src: '/images/hero/half-v2.webp',
    productSlug: 'half-moon-planter-light',
    position: '75% 50%',
    phonePosition: '93% 50%',
  },
  {
    src: '/images/hero/curve-v2.webp',
    productSlug: 'wave-shelf',
    position: '76% 50%',
    phonePosition: '95% 50%',
  },
] as const;
