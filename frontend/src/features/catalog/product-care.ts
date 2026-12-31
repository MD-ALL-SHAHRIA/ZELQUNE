import type { Locale } from '@/i18n/config';

/** Care advice for one piece (docs/copy-en.md, docs/copy-bn.md: "Care, piece by piece"). */
export const PRODUCT_CARE: Record<string, Record<Locale, string[]>> = {
  'mallow-lamp': {
    en: [
      'Use the LED type listed in Details. Other bulbs get hot, and heat softens the print.',
      'Before you clean it or change the bulb, unplug it and let it cool.',
      'Lift it by the base, not the shade.',
      'Dust the petals with a soft, dry cloth; a clean paintbrush reaches the folds.',
      'Keep it indoors, away from water, strong sun and the stove.',
    ],
    bn: [
      'Details-এ লেখা ধরনের LED ব্যবহার করুন। অন্য বাল্ব গরম হয়, আর তাপে প্রিন্ট নরম হয়ে যায়।',
      'পরিষ্কার বা বাল্ব বদলানোর আগে প্লাগ খুলে ঠান্ডা হতে দিন।',
      'সরানোর সময় শেড নয়, বেস ধরুন।',
      'শুকনো নরম কাপড়ে পাপড়ি মুছুন; ভাঁজের ধুলোর জন্য পরিষ্কার তুলি ভালো।',
      'ঘরের ভেতরে রাখুন, পানি, কড়া রোদ আর চুলা থেকে দূরে।',
    ],
  },
  'velora-lamp': {
    en: [
      'Use the LED type listed in Details. Other bulbs get hot, and heat softens the print.',
      'Unplug it and let it cool before you twist off the shade.',
      'Dust along each petal with a soft, dry cloth.',
      'Keep it indoors, away from water, strong sun and the stove.',
    ],
    bn: [
      'Details-এ লেখা ধরনের LED ব্যবহার করুন। অন্য বাল্ব গরম হয়, আর তাপে প্রিন্ট নরম হয়ে যায়।',
      'শেড ঘুরিয়ে খোলার আগে প্লাগ খুলে ঠান্ডা হতে দিন।',
      'প্রতিটি পাপড়ি বরাবর শুকনো নরম কাপড়ে মুছুন।',
      'ঘরের ভেতরে রাখুন, পানি, কড়া রোদ আর চুলা থেকে দূরে।',
    ],
  },
  'velora-mini-lamp': {
    en: [
      'Use LED bulbs only. Other bulbs get hot, and heat softens the print.',
      'Before you clean it or change the bulb, unplug it and let it cool.',
      'Dust along the ribs with a soft, dry cloth.',
      'Keep it indoors, away from water, strong sun and the stove.',
    ],
    bn: [
      'শুধু LED বাল্ব ব্যবহার করুন। অন্য বাল্ব গরম হয়, আর তাপে প্রিন্ট নরম হয়ে যায়।',
      'পরিষ্কার বা বাল্ব বদলানোর আগে প্লাগ খুলে ঠান্ডা হতে দিন।',
      'রেখা বরাবর শুকনো নরম কাপড়ে মুছুন।',
      'ঘরের ভেতরে রাখুন, পানি, কড়া রোদ আর চুলা থেকে দূরে।',
    ],
  },
  'arbora-lamp': {
    en: [
      'Use the LED type listed in Details. Other bulbs get hot, and heat softens the print.',
      'Before you clean it or change the bulb, unplug it and let it cool.',
      'Dust between the branches with a soft, dry brush.',
      'Keep it indoors, away from water, strong sun and the stove.',
    ],
    bn: [
      'Details-এ লেখা ধরনের LED ব্যবহার করুন। অন্য বাল্ব গরম হয়, আর তাপে প্রিন্ট নরম হয়ে যায়।',
      'পরিষ্কার বা বাল্ব বদলানোর আগে প্লাগ খুলে ঠান্ডা হতে দিন।',
      'ডালের ফাঁকের ধুলো শুকনো নরম ব্রাশে ঝাড়ুন।',
      'ঘরের ভেতরে রাখুন, পানি, কড়া রোদ আর চুলা থেকে দূরে।',
    ],
  },
  'ember-lamp': {
    en: [
      'Use the LED type listed in Details. Other bulbs get hot, and heat softens the print.',
      'Before you clean it or change the bulb, unplug it and let it cool.',
      'Dust it with a soft, dry cloth.',
      'Keep it indoors, away from water, strong sun and the stove.',
    ],
    bn: [
      'Details-এ লেখা ধরনের LED ব্যবহার করুন। অন্য বাল্ব গরম হয়, আর তাপে প্রিন্ট নরম হয়ে যায়।',
      'পরিষ্কার বা বাল্ব বদলানোর আগে প্লাগ খুলে ঠান্ডা হতে দিন।',
      'শুকনো নরম কাপড়ে মুছুন।',
      'ঘরের ভেতরে রাখুন, পানি, কড়া রোদ আর চুলা থেকে দূরে।',
    ],
  },
  'fairy-tree-planter': {
    en: [
      'Lift out the top pot, water it at the sink and let it drip.',
      'Empty the space below the pot before you put it back.',
      'Mist the moss in the pods lightly.',
      'Give it a bright spot, but not hours of strong, hot sun, which can bend a printed pot.',
      'Dust it with a soft brush. No hot water, no dishwasher.',
    ],
    bn: [
      'ওপরের টব তুলে বেসিনে পানি দিন, তারপর পানি ঝরতে দিন।',
      'টব বসানোর আগে নিচে জমা পানি ফেলে দিন।',
      'ঝুলন্ত খোপের মসে হালকা পানি ছিটান।',
      'উজ্জ্বল জায়গায় রাখুন, তবে দীর্ঘ সময় কড়া রোদে নয়; তাতে প্রিন্ট করা টব বেঁকে যেতে পারে।',
      'নরম ব্রাশে ধুলো ঝাড়ুন। গরম পানি বা ডিশওয়াশার নয়।',
    ],
  },
  'drape-tulip-planter-duo': {
    en: [
      'Tulip: lift out the inner pot, water it at the sink and let it drip.',
      'Drape: water slowly, then empty the saucer.',
      'Give it a bright spot, but not hours of strong, hot sun, which can bend a printed pot.',
      'Wipe it with a slightly damp cloth. No hot water, no dishwasher.',
    ],
    bn: [
      'টিউলিপ: ভেতরের টব তুলে বেসিনে পানি দিন, তারপর পানি ঝরতে দিন।',
      'ড্রেপ: ধীরে পানি দিন, তারপর সসার খালি করুন।',
      'উজ্জ্বল জায়গায় রাখুন, তবে দীর্ঘ সময় কড়া রোদে নয়; তাতে প্রিন্ট করা টব বেঁকে যেতে পারে।',
      'হালকা ভেজা কাপড়ে মুছুন। গরম পানি বা ডিশওয়াশার নয়।',
    ],
  },
  'spiral-tide-planter-pair': {
    en: [
      'There are no drainage holes, so water a little at a time.',
      'Or keep the plant in a small nursery pot inside.',
      'Give it a bright spot, but not hours of strong, hot sun, which can bend a printed pot.',
      'Wipe it with a slightly damp cloth. No hot water, no dishwasher.',
    ],
    bn: [
      'নিচে ছিদ্র নেই, তাই একবারে অল্প পানি দিন।',
      'অথবা গাছটি ছোট নার্সারি টবে রেখে ভেতরে বসান।',
      'উজ্জ্বল জায়গায় রাখুন, তবে দীর্ঘ সময় কড়া রোদে নয়; তাতে প্রিন্ট করা টব বেঁকে যেতে পারে।',
      'হালকা ভেজা কাপড়ে মুছুন। গরম পানি বা ডিশওয়াশার নয়।',
    ],
  },
  'crescent-planter-set': {
    en: [
      'Water until it drips into the base.',
      'Then lift the pots and empty the bases.',
      'Give it a bright spot, but not hours of strong, hot sun, which can bend a printed pot.',
      'Wipe it with a slightly damp cloth. No hot water, no dishwasher.',
    ],
    bn: [
      'বেসে পানি নামা পর্যন্ত পানি দিন।',
      'তারপর টব তুলে বেসের পানি ফেলে দিন।',
      'উজ্জ্বল জায়গায় রাখুন, তবে দীর্ঘ সময় কড়া রোদে নয়; তাতে প্রিন্ট করা টব বেঁকে যেতে পারে।',
      'হালকা ভেজা কাপড়ে মুছুন। গরম পানি বা ডিশওয়াশার নয়।',
    ],
  },
  'desk-organizer': {
    en: [
      'Lift the cups off the tray to empty and clean them.',
      'Wipe with a slightly damp cloth, then dry. No hot water, no dishwasher.',
      'Keep it away from strong, hot sun and heaters.',
    ],
    bn: [
      'খালি ও পরিষ্কার করতে কাপগুলো ট্রে থেকে তুলে নিন।',
      'হালকা ভেজা কাপড়ে মুছে শুকিয়ে নিন। গরম পানি বা ডিশওয়াশার নয়।',
      'কড়া রোদ আর হিটার থেকে দূরে রাখুন।',
    ],
  },
  'ghost-pen-cup': {
    en: [
      'Dust the face with a soft, dry cloth.',
      'Wipe ink marks before they dry, with a slightly damp cloth.',
      'No hot water, no dishwasher, no strong, hot sun.',
    ],
    bn: [
      'মুখটা শুকনো নরম কাপড়ে মুছুন।',
      'কালি লাগলে শুকানোর আগেই হালকা ভেজা কাপড়ে মুছুন।',
      'গরম পানি, ডিশওয়াশার বা কড়া রোদ নয়।',
    ],
  },
  'flora-flake-book-clips': {
    en: [
      'Slide it on gently, over a few pages at a time.',
      'Dust it with a soft, dry cloth. No hot water, no dishwasher.',
      'Do not leave it in a hot car or in strong sun: heat softens the print.',
    ],
    bn: [
      'একসঙ্গে অল্প কয়েকটি পাতায় আলতো করে লাগান।',
      'শুকনো নরম কাপড়ে মুছুন। গরম পানি বা ডিশওয়াশার নয়।',
      'গরম গাড়ি বা কড়া রোদে রেখে দেবেন না; তাপে প্রিন্ট নরম হয়ে যায়।',
    ],
  },
  'orbital-calendar': {
    en: [
      'Turn the crank gently, one click at a time. Do not force it.',
      'Lift it by the base, with both hands, not by the ring or the crank.',
      'Dust the gears with a soft, dry brush. No water, no oil.',
      'Keep it away from strong, hot sun, heaters and hot cars: heat softens the print.',
    ],
    bn: [
      'হাতলটি আলতো করে, একবারে এক ক্লিক ঘোরান। জোর করবেন না।',
      'সরানোর সময় রিং বা হাতল নয়, দুই হাতে নিচের বেস ধরুন।',
      'গিয়ারের ধুলো শুকনো নরম ব্রাশে ঝাড়ুন। পানি বা তেল নয়।',
      'কড়া রোদ, হিটার আর গরম গাড়ি থেকে দূরে রাখুন; তাপে প্রিন্ট নরম হয়ে যায়।',
    ],
  },
  'ribbed-bud-vase-trio': {
    en: [
      'Dust along the ribs with a soft, dry brush.',
      'Use light stems in the small vase, so it does not tip over.',
      'Keep it away from strong, hot sun and heaters. No hot water, no dishwasher.',
    ],
    bn: [
      'রিব বরাবর শুকনো নরম ব্রাশে ধুলো ঝাড়ুন।',
      'ছোট ভাসে হালকা ডাল রাখুন, যাতে কাত হয়ে না পড়ে।',
      'কড়া রোদ আর হিটার থেকে দূরে রাখুন। গরম পানি বা ডিশওয়াশার নয়।',
    ],
  },
  'teardrop-vase': {
    en: [
      'Dust it with a soft, dry brush.',
      'Lift it with both hands around the body, not by the neck.',
      'Choose light stems and spread them evenly, so it stands steady.',
      'Keep it away from strong, hot sun and heaters. No hot water, no dishwasher.',
    ],
    bn: [
      'শুকনো নরম ব্রাশে ধুলো ঝাড়ুন।',
      'সরানোর সময় গলা নয়, দুই হাতে মাঝের অংশ ধরুন।',
      'হালকা ডাল নিন আর সমানভাবে ছড়িয়ে সাজান, তাহলে স্থির থাকবে।',
      'কড়া রোদ আর হিটার থেকে দূরে রাখুন। গরম পানি বা ডিশওয়াশার নয়।',
    ],
  },
};
