export type VesselId =
  | 'slime'
  | 'goblin'
  | 'skeleton'
  | 'mimic'
  | 'hobgoblin'
  | 'pyromancer'
  | 'dragonkin'
  | 'archlich';

export type ElementType = 'physical' | 'acid' | 'fire' | 'lightning' | 'necro';

export interface InheritedSkillDef {
  id: string;
  vesselId: VesselId;
  name: string;
  shortDesc: string;
  fullDesc: string;
  tint: string;
}

export interface VesselDef {
  id: VesselId;
  tier: 1 | 2 | 3;
  name: string;
  title: string;
  tint: string;
  unlockCost: number; // Soul Shards
  evolvesFrom: VesselId[];
  stats: {
    hp: number;
    mp: number;
    atk: number;
    speed: number;
    range: number;
    fireRate: number; // attacks per second
    crit: number; // 0..1
    armor: number; // flat % reduction cap
    knockback: number;
  };
  attackElement: ElementType;
  attackName: string;
  activeSkill: {
    name: string;
    element: ElementType;
    chargeCost: number; // 0..100
    desc: string;
  };
  inheritedSkill: InheritedSkillDef;
  lore: string;
}

export const VESSELS: Record<VesselId, VesselDef> = {
  slime: {
    id: 'slime',
    tier: 1,
    name: 'Slime Purba',
    title: 'Wadah Tier I · Koloni Asam',
    tint: '#36f28f',
    unlockCost: 0,
    evolvesFrom: [],
    stats: {
      hp: 185,
      mp: 100,
      atk: 25,
      speed: 6.1,
      range: 9.6,
      fireRate: 1.8,
      crit: 0.14,
      armor: 15,
      knockback: 2.6,
    },
    attackElement: 'acid',
    attackName: 'Tembakan Gel Korosif',
    activeSkill: {
      name: 'Semburan Asam',
      element: 'acid',
      chargeCost: 100,
      desc: 'Menembakkan 5 mortir asam pekat yang melelehkan zirah musuh dan meninggalkan kubangan racun selama 5 detik.',
    },
    inheritedSkill: {
      id: 'gelatinous_body',
      vesselId: 'slime',
      name: 'Tubuh Gelatin',
      shortDesc: '-25% DMG Fisik & Kebal Racun/Api Lantai',
      fullDesc: 'Meredam 25% serangan fisik, kebal penuh terhadap lantai terbakar & asam, serta memulihkan 2 HP/detik.',
      tint: '#36f28f',
    },
    lore: 'Wadah paling rendah di dasar penjara bawah tanah, namun inti gelatinnya mampu melarutkan baja ksatria.',
  },
  goblin: {
    id: 'goblin',
    tier: 1,
    name: 'Goblin Bayangan',
    title: 'Wadah Tier I · Pengintai Cepat',
    tint: '#84f542',
    unlockCost: 0,
    evolvesFrom: [],
    stats: {
      hp: 155,
      mp: 100,
      atk: 28,
      speed: 7.3,
      range: 8.2,
      fireRate: 2.35,
      crit: 0.25,
      armor: 10,
      knockback: 2.2,
    },
    attackElement: 'physical',
    attackName: 'Belati Kembar Kilat',
    activeSkill: {
      name: 'Tusuk Bayangan',
      element: 'physical',
      chargeCost: 100,
      desc: 'Menerjang menembus barisan musuh dengan tebasan belati kritikal 2,8x DMG dan efek pendarahan.',
    },
    inheritedSkill: {
      id: 'scavenger_instinct',
      vesselId: 'goblin',
      name: 'Naluri Pemulung',
      shortDesc: '+40% Gold/Shard & +15% Peluang Kritikal',
      fullDesc: 'Meningkatkan perolehan Gold serta Soul Shard sebesar 40%, menambah +15% Crit Rate, dan peluang drop bola penyembuh.',
      tint: '#84f542',
    },
    lore: 'Gesit, licik, dan mematikan dari titik buta. Setiap kantong emas petualang adalah miliknya.',
  },
  skeleton: {
    id: 'skeleton',
    tier: 1,
    name: 'Tengkorak Abadi',
    title: 'Wadah Tier I · Penombak Tulang',
    tint: '#56e4ff',
    unlockCost: 0,
    evolvesFrom: [],
    stats: {
      hp: 168,
      mp: 110,
      atk: 27,
      speed: 6.4,
      range: 10.8,
      fireRate: 1.9,
      crit: 0.18,
      armor: 12,
      knockback: 3.0,
    },
    attackElement: 'necro',
    attackName: 'Tombak Tulang Penembus',
    activeSkill: {
      name: 'Badai Tombak',
      element: 'necro',
      chargeCost: 100,
      desc: 'Melepaskan kipas 7 tombak tulang raksasa yang menembus seluruh musuh segaris dan menghempas mereka ke dinding.',
    },
    inheritedSkill: {
      id: 'undying_will',
      vesselId: 'skeleton',
      name: 'Tekad Tak Mati',
      shortDesc: 'Selamat dari Serangan Maut 1x Tiap Lantai',
      fullDesc: 'Saat menerima serangan mematikan, bertahan hidup dengan 35% HP, kebal 2,5 detik, dan meledakkan gelombang roh (1x per lantai).',
      tint: '#56e4ff',
    },
    lore: 'Prajurit kuno yang menolak tidur abadi. Tulang-tulangnya ditempa oleh dendam terhadap Tujuh Naga.',
  },
  mimic: {
    id: 'mimic',
    tier: 2,
    name: 'Peti Mimic Buas',
    title: 'Wadah Tier II · Pemangsa Harta',
    tint: '#ffc836',
    unlockCost: 55,
    evolvesFrom: ['slime', 'goblin'],
    stats: {
      hp: 205,
      mp: 110,
      atk: 32,
      speed: 6.2,
      range: 8.6,
      fireRate: 1.85,
      crit: 0.22,
      armor: 16,
      knockback: 4.0,
    },
    attackElement: 'physical',
    attackName: 'Taring Besi & Koin Emas',
    activeSkill: {
      name: 'Rahang Mimic',
      element: 'physical',
      chargeCost: 100,
      desc: 'Melompat dan menerkam area depan dengan rahang bergerigi 3,4x DMG, memicu Stun 1,5 detik & menjatuhkan Gold ekstra.',
    },
    inheritedSkill: {
      id: 'treasure_hunger',
      vesselId: 'mimic',
      name: 'Lapar Harta Karun',
      shortDesc: '+3% ATK Tiap 40 Gold yang Dikumpulkan',
      fullDesc: 'Mengubah ketamakan menjadi kekuatan murni: menambah +3% Attack Damage untuk setiap 40 Gold di kantong (maks +120%).',
      tint: '#ffc836',
    },
    lore: 'Bukan peti biasa. Di balik kayu berukir emasnya bersembunyi deretan taring pemutus zirah.',
  },
  hobgoblin: {
    id: 'hobgoblin',
    tier: 2,
    name: 'Ksatria Hobgoblin',
    title: 'Wadah Tier II · Benteng Baja',
    tint: '#ff8547',
    unlockCost: 65,
    evolvesFrom: ['goblin', 'skeleton'],
    stats: {
      hp: 230,
      mp: 105,
      atk: 31,
      speed: 6.2,
      range: 8.2,
      fireRate: 1.8,
      crit: 0.16,
      armor: 20,
      knockback: 5.8,
    },
    attackElement: 'physical',
    attackName: 'Hantaman Gada Baja',
    activeSkill: {
      name: 'Seruduk Perisai',
      element: 'physical',
      chargeCost: 100,
      desc: 'Menerjang maju dengan perisai menara; musuh yang terhempas menabrak dinding terkena WALL SLAM (+150% DMG & Stun 2 detik)!',
    },
    inheritedSkill: {
      id: 'heavy_counter',
      vesselId: 'hobgoblin',
      name: 'Pantulan Perisai Berat',
      shortDesc: 'Perisai Awal Tiap Ruang & Pantul 60% DMG',
      fullDesc: 'Memulai setiap ruangan dengan Perisai Pelindung 25% Max HP dan memantulkan 60% serangan jarak dekat sebagai gelombang kejut.',
      tint: '#ff8547',
    },
    lore: 'Komandan barisan depan legiun bawah tanah. Satu ayunan perisainya meruntuhkan pilar batu.',
  },
  pyromancer: {
    id: 'pyromancer',
    tier: 2,
    name: 'Lizardman Pyromancer',
    title: 'Wadah Tier II · Penyihir Sisik Api',
    tint: '#ff5726',
    unlockCost: 75,
    evolvesFrom: ['slime', 'skeleton'],
    stats: {
      hp: 190,
      mp: 140,
      atk: 34,
      speed: 6.4,
      range: 11.4,
      fireRate: 1.9,
      crit: 0.2,
      armor: 14,
      knockback: 3.1,
    },
    attackElement: 'fire',
    attackName: 'Bola Magma Naga',
    activeSkill: {
      name: 'Api Neraka',
      element: 'fire',
      chargeCost: 100,
      desc: 'Meledakkan cincin api raksasa yang membakar seluruh musuh sekitar dan langsung menyulut genangan minyak menjadi lautan api!',
    },
    inheritedSkill: {
      id: 'dragon_scale',
      vesselId: 'pyromancer',
      name: 'Sisik Naga Api',
      shortDesc: '-50% DMG Api/Naga & Ledakan Magma Ke-4',
      fullDesc: 'Meredam 50% semburan api Boss Naga, kebal efek terbakar, dan setiap serangan ke-4 meledakkan percikan magma area.',
      tint: '#ff5726',
    },
    lore: 'Darah naga tipis mengalir di nadinya, memberinya kendali atas api purba yang tak pernah padam.',
  },
  dragonkin: {
    id: 'dragonkin',
    tier: 3,
    name: 'Ksatria Dragonkin',
    title: 'Wadah Tier III · Pewaris Takhta Naga',
    tint: '#ffb82e',
    unlockCost: 165,
    evolvesFrom: ['hobgoblin', 'pyromancer', 'mimic'],
    stats: {
      hp: 245,
      mp: 150,
      atk: 38,
      speed: 6.8,
      range: 10.0,
      fireRate: 2.0,
      crit: 0.22,
      armor: 18,
      knockback: 4.8,
    },
    attackElement: 'fire',
    attackName: 'Tebasan Pedang Rune',
    activeSkill: {
      name: 'Napas Naga',
      element: 'lightning',
      chargeCost: 100,
      desc: 'Mengepakkan sayap naga dan menyapu ruangan dengan semburan api-petir dahsyat: menyulut minyak sekaligus menyetrum genangan air!',
    },
    inheritedSkill: {
      id: 'draconic_aura',
      vesselId: 'dragonkin',
      name: 'Aura Penguasa Naga',
      shortDesc: 'Pulih 3% HP & +8% Ult Tiap Membunuh Musuh',
      fullDesc: 'Setiap musuh yang tewas memulihkan 3% Max HP dan mengisi 8% Ultimate, sambil mengintimidasi musuh sekitar (-12% kecepatan).',
      tint: '#ffb82e',
    },
    lore: 'Wujud puncak petarung reinkarnasi. Pedang rune di tangannya mampu membelah sisik Tujuh Naga Purba.',
  },
  archlich: {
    id: 'archlich',
    tier: 3,
    name: 'Arch-Lich Penguasa Roh',
    title: 'Wadah Tier III · Raja Kematian Abadi',
    tint: '#c084fc',
    unlockCost: 180,
    evolvesFrom: ['pyromancer', 'hobgoblin', 'mimic'],
    stats: {
      hp: 215,
      mp: 180,
      atk: 39,
      speed: 6.5,
      range: 12.0,
      fireRate: 1.95,
      crit: 0.22,
      armor: 15,
      knockback: 3.6,
    },
    attackElement: 'lightning',
    attackName: 'Sabit Jiwa & Petir',
    activeSkill: {
      name: 'Legiun Mati',
      element: 'necro',
      chargeCost: 100,
      desc: 'Meledakkan nova kematian dan memanggil 3 Ksatria Roh Tengkorak sekutu yang memburu serta mencabik musuh selama 14 detik!',
    },
    inheritedSkill: {
      id: 'soul_siphon',
      vesselId: 'archlich',
      name: 'Penyedot Jiwa Abadi',
      shortDesc: 'Kematian Musuh Pulihkan 3,5% HP & Sambaran Roh',
      fullDesc: 'Setiap kematian unit melepaskan roh pencari yang memulihkan 3,5% HP, menambah +10% Ultimate, dan menyambar musuh terdekat.',
      tint: '#c084fc',
    },
    lore: 'Menguasai batas hidup dan mati. Bahkan penjaga naga yang tumbang akan bangkit berlutut menjadi pasukannya.',
  },
};

export const VESSEL_ORDER: VesselId[] = [
  'slime',
  'goblin',
  'skeleton',
  'mimic',
  'hobgoblin',
  'pyromancer',
  'dragonkin',
  'archlich',
];

export interface GoddessBlessing {
  id: string;
  name: string;
  desc: string;
  tint: string;
}

export const GODDESS_BLESSINGS: GoddessBlessing[] = [
  {
    id: 'storm_conduit',
    name: 'Berkah Dewi Badai',
    desc: 'Serangan menyambar petir berantai & menyetrum musuh di genangan air (AoE Stun).',
    tint: '#44ddff',
  },
  {
    id: 'primordial_flame',
    name: 'Berkah Dewi Api Purba',
    desc: '+22% Damage ke Boss Naga & serangan menyulut genangan minyak menjadi api.',
    tint: '#ff7b29',
  },
  {
    id: 'titan_gale',
    name: 'Berkah Dewi Angin Raksasa',
    desc: '+65% dorongan Knockback untuk menghantam musuh ke dinding (Wall-Slam Stun) & +12% Gerak.',
    tint: '#7ef29d',
  },
  {
    id: 'immortal_chalice',
    name: 'Berkah Cawan Abadi',
    desc: '+30% Max HP, +1 Ramuan Merah ekstra tiap naik lantai, dan +20% efek pemulihan.',
    tint: '#ff5d7a',
  },
  {
    id: 'fate_dice',
    name: 'Berkah Takdir D20',
    desc: '+4 bonus lemparan dadu D20 di Altar Terkutuk & +35% perolehan Soul Shard.',
    tint: '#c996ff',
  },
];

export interface RunUpgradeCard {
  id: string;
  name: string;
  rarity: 'cyan' | 'gold' | 'violet';
  category: string;
  desc: string;
}

export const RUN_UPGRADE_CARDS: RunUpgradeCard[] = [
  {
    id: 'chain_arc',
    name: 'Konduktor Petir',
    rarity: 'cyan',
    category: 'SINERGI AIR',
    desc: 'Serangan memercikkan listrik ke 2 musuh terdekat & menyetrum genangan air (Stun 1,2 dtk).',
  },
  {
    id: 'wall_breaker',
    name: 'Palu Gravitasi',
    rarity: 'cyan',
    category: 'WALL SLAM',
    desc: '+75% daya dorong Knockback dan +60% bonus kerusakan saat musuh menghantam dinding/pilar.',
  },
  {
    id: 'twin_fang',
    name: 'Proyektil Kembar',
    rarity: 'gold',
    category: 'MULTI-SERANG',
    desc: 'Menembakkan +1 proyektil tambahan menyebar dengan 100% ATK penuh (tanpa penalti damage).',
  },
  {
    id: 'oil_igniter',
    name: 'Inti Bara Magma',
    rarity: 'cyan',
    category: 'SINERGI MINYAK',
    desc: 'Serangan menyulut genangan minyak & memberi efek Bakar 18 DMG/dtk selama 3 detik.',
  },
  {
    id: 'mana_harvester',
    name: 'Kristal Mana Rakus',
    rarity: 'cyan',
    category: 'ULTIMATE',
    desc: 'Menghancurkan Kristal Mana & membunuh musuh mengisi Ultimate +40% lebih cepat.',
  },
  {
    id: 'crimson_fang',
    name: 'Taring Vampir Kuno',
    rarity: 'gold',
    category: 'SUSTAIN',
    desc: 'Memulihkan +6 HP setiap mengalahkan musuh dan +18% Attack Speed.',
  },
  {
    id: 'piercing_rune',
    name: 'Rune Penembus Sisik',
    rarity: 'gold',
    category: 'KRITIKAL',
    desc: 'Serangan menembus +1 target ekstra, +15% Crit Rate, dan +40% Crit Damage.',
  },
  {
    id: 'aegis_ward',
    name: 'Perisai Astral',
    rarity: 'cyan',
    category: 'PERTAHANAN',
    desc: '+45 Max HP dan memberikan 40 poin Perisai Pelindung yang pulih setiap ganti ruangan.',
  },
  {
    id: 'dragon_slayer',
    name: 'Segel Pembunuh Naga',
    rarity: 'violet',
    category: 'MITOS',
    desc: '+32% Attack Damage murni dan memperlambat proyektil musuh di sekitarmu sebesar 25%.',
  },
  {
    id: 'meteor_crown',
    name: 'Mahkota Bintang Jatuh',
    rarity: 'violet',
    category: 'MITOS',
    desc: 'Setiap 4,5 detik menjatuhkan meteor api otomatis ke musuh terkuat (menyulut lantai minyak!).',
  },
  {
    id: 'phantom_boots',
    name: 'Sepatu Kilat Hampa',
    rarity: 'cyan',
    category: 'MOBILITAS',
    desc: '+18% kecepatan gerak, cooldown Dash -35%, dan Dash meninggalkan ledakan kejut.',
  },
  {
    id: 'greed_crown',
    name: 'Mahkota Raja Emas',
    rarity: 'gold',
    category: 'EKONOMI',
    desc: 'Langsung dapat +70 Gold & +10 Soul Shard, serta +22% ATK selama HP di atas 60%.',
  },
  {
    id: 'parry_riposte',
    name: 'Cermin Pembalik Takdir',
    rarity: 'violet',
    category: 'PARRY',
    desc: 'Parry Deflect memantulkan 3 kilat pencari sekaligus, menghancurkan zirah penyerang (+50% DMG diterima), & pulih +12% HP.',
  },
  {
    id: 'hunter_mark',
    name: 'Segel Pemburu Fokus',
    rarity: 'gold',
    category: 'FOKUS TARGET',
    desc: 'Target terkunci (Tap musuh / tombol FOKUS) menerima +30% Damage ekstra & meledak saat tewas.',
  },
  {
    id: 'venom_nova',
    name: 'Kelenjar Racun Purba',
    rarity: 'cyan',
    category: 'RACUN AREA',
    desc: 'Musuh yang tewas meledakkan kabut racun korosif yang meracuni musuh sekitar selama 3,5 detik.',
  },
  {
    id: 'thunder_orb',
    name: 'Bola Petir Penjaga',
    rarity: 'gold',
    category: 'ORBIT',
    desc: 'Setiap 3 detik memancarkan kilat pelindung otomatis ke musuh terdekat yang mencoba mendekat.',
  },
  {
    id: 'berserk_heart',
    name: 'Jantung Amuk Naga',
    rarity: 'violet',
    category: 'MODE AMUK',
    desc: 'Ambang Mode Amuk (Rank S) turun dari 18 ke 12 kombo, dan memberi +25% kecepatan serangan.',
  },
  {
    id: 'glacial_core',
    name: 'Kristal Pembeku Darah',
    rarity: 'cyan',
    category: 'KONTROL',
    desc: 'Serangan kritikal memperlambat gerak & kecepatan serang target sebesar 35% selama 2,2 detik.',
  },
];

export const MASTERY_FALLBACK_CARDS: RunUpgradeCard[] = [
  {
    id: 'mastery_atk',
    name: 'Kitab Ketajaman Abadi',
    rarity: 'gold',
    category: 'PENGUASAAN',
    desc: 'Meningkatkan +14% Attack Damage permanen selama sisa ekspedisi ini (dapat ditumpuk).',
  },
  {
    id: 'mastery_vitality',
    name: 'Kitab Darah Naga',
    rarity: 'cyan',
    category: 'PENGUASAAN',
    desc: 'Menambah +35 Max HP dan langsung memulihkan +45 HP saat ini (dapat ditumpuk).',
  },
  {
    id: 'mastery_fortune',
    name: 'Kitab Harta Bawah Tanah',
    rarity: 'gold',
    category: 'PENGUASAAN',
    desc: 'Langsung memperoleh +75 Gold dan +1 botol Ramuan Merah untuk lantai berikutnya.',
  },
];

export interface D20EventDef {
  id: string;
  title: string;
  subtitle: string;
  desc: string;
  dc: number; // Difficulty Class
  safeLabel: string;
  safeDesc: string;
  rollLabel: string;
  rollDesc: string;
}

export const D20_EVENTS: D20EventDef[] = [
  {
    id: 'blood_dragon_altar',
    title: 'Altar Darah Naga Purba',
    subtitle: 'PERTARUHAN TAKDIR · D20',
    desc: 'Sebuah patung naga obsidian berdenyut memancarkan kristal jiwa merah. Sentuh inti kutukannya atau ambil serpihan aman di kakinya?',
    dc: 11,
    safeLabel: 'Ambil Serpihan Aman',
    safeDesc: 'Pulihkan +35% HP & peroleh +6 Soul Shard tanpa risiko.',
    rollLabel: 'Lempar D20 (DC 11) · Serap Inti Naga',
    rollDesc: 'Sukses: Relik Segel Naga (+32% ATK) & +15 Shard! Gagal: Terkena kutukan -20% HP saat ini.',
  },
  {
    id: 'chained_royal_chest',
    title: 'Peti Rantai Emas Terkutuk',
    subtitle: 'PERTARUHAN MIMIC · D20',
    desc: 'Peti kerajaan berbalut rantai rune bergetar pelan di sudut ruangan. Bisa jadi pusaka legendaris—atau jebakan maut.',
    dc: 10,
    safeLabel: 'Bongkar Gembok Luar',
    safeDesc: 'Dapatkan +65 Gold & +1 Ramuan Merah dengan aman.',
    rollLabel: 'Lempar D20 (DC 10) · Buka Paksa Peti',
    rollDesc: 'Sukses: +120 Gold, +18 Shard & Proyektil Kembar! Gagal: Ledakan jebakan (-20% HP saat ini) namun tetap dapat +40 Gold.',
  },
  {
    id: 'abyssal_fountain',
    title: 'Mata Air Roh Bawah Tanah',
    subtitle: 'MATA AIR MANA · D20',
    desc: 'Air bercahaya biru-ungu mengalir dari tengkorak raksasa. Meminumnya bisa membangkitkan bakat terpendam wadahmu.',
    dc: 12,
    safeLabel: 'Basuh Luka & Isi Botol',
    safeDesc: 'Pulihkan 50% HP & tambah +1 Ramuan Merah.',
    rollLabel: 'Lempar D20 (DC 12) · Teguk Air Roh',
    rollDesc: 'Sukses: Max HP +55, Ultimate 100% & Rune Penembus! Gagal: Keracunan eter (-18% HP saat ini) namun Ultimate terisi penuh.',
  },
  {
    id: 'obsidian_anvil',
    title: 'Paron Tempa Obsidian',
    subtitle: 'TEMPA KUTUKAN · D20',
    desc: 'Palu raksasa tergantung di atas bara abadi. Kamu bisa menempa senjatamu dengan aman atau memukulkan batu jiwa ke intinya.',
    dc: 11,
    safeLabel: 'Asah Tepi Senjata',
    safeDesc: 'Dapatkan +10% ATK selama run ini & +40 Perisai.',
    rollLabel: 'Lempar D20 (DC 11) · Tempa Inti Bara',
    rollDesc: 'Sukses: +24% ATK run ini & Relik Cermin Parry! Gagal: Percikan bara (-18% HP saat ini) namun dapat +35 Perisai.',
  },
  {
    id: 'dragon_gambler_shrine',
    title: 'Kuil Bayangan Sang Penjudi',
    subtitle: 'TARUHAN BAYANGAN · D20',
    desc: 'Patung bertopeng dua wajah menadahkan timbangan emas. Berikan persembahan kecil atau pertaruhkan darahmu demi kekuatan kilat.',
    dc: 10,
    safeLabel: 'Ambil Koin Persembahan',
    safeDesc: 'Kantongi +70 Gold & pulihkan +25% HP dengan aman.',
    rollLabel: 'Lempar D20 (DC 10) · Balik Timbangan Takdir',
    rollDesc: 'Sukses: +110 Gold, +14 Shard & Sepatu Kilat Hampa! Gagal: Timbangan patah (-20% HP saat ini) namun dapat +45 Gold.',
  },
];

export interface PermanentUpgrades {
  hpLv: number;
  atkLv: number;
  shardLv: number;
  potionLv: number;
}

export interface RunHistoryEntry {
  id: string;
  cycle: number;
  vesselId: VesselId;
  inheritedSkillId: string | null;
  floor: number;
  score: number;
  kills: number;
  shardsEarned: number;
  cause: string;
  victory?: boolean;
  timestamp: string;
}

export interface SaveData {
  playerName: string;
  cycle: number;
  soulShards: number;
  highScore: number;
  bestFloor: number;
  victories: number;
  onboardingDone: boolean;
  unlockedVessels: VesselId[];
  unlockedInheritedSkills: string[];
  selectedVessel: VesselId;
  selectedInheritedSkill: string | null;
  activeBlessingId: string;
  permUpgrades: PermanentUpgrades;
  soundOn: boolean;
  history: RunHistoryEntry[];
}

export const STORAGE_KEY = 'dragon_reincarnation_save_v1';

export const DEFAULT_SAVE: SaveData = {
  playerName: 'JiwaTersesat',
  cycle: 1,
  soulShards: 0,
  highScore: 0,
  bestFloor: 1,
  victories: 0,
  onboardingDone: false,
  unlockedVessels: ['slime', 'goblin', 'skeleton'],
  unlockedInheritedSkills: ['gelatinous_body', 'scavenger_instinct', 'undying_will'],
  selectedVessel: 'goblin',
  selectedInheritedSkill: 'gelatinous_body',
  activeBlessingId: 'storm_conduit',
  permUpgrades: {
    hpLv: 0,
    atkLv: 0,
    shardLv: 0,
    potionLv: 0,
  },
  soundOn: true,
  history: [],
};

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      permUpgrades: {
        ...DEFAULT_SAVE.permUpgrades,
        ...(parsed.permUpgrades || {}),
      },
      unlockedVessels: Array.isArray(parsed.unlockedVessels) && parsed.unlockedVessels.length > 0
        ? parsed.unlockedVessels
        : DEFAULT_SAVE.unlockedVessels,
      unlockedInheritedSkills: Array.isArray(parsed.unlockedInheritedSkills) && parsed.unlockedInheritedSkills.length > 0
        ? parsed.unlockedInheritedSkills
        : DEFAULT_SAVE.unlockedInheritedSkills,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 15) : [],
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export const ARENA_MILESTONES: { name: string; vessel: string; floor: number; score: number }[] = [
  { name: 'Kaisar Naga', vessel: 'Ksatria Dragonkin', floor: 5, score: 55000 },
  { name: 'Pemburu Purba', vessel: 'Arch-Lich', floor: 3, score: 28000 },
  { name: 'Ksatria Besi', vessel: 'Ksatria Hobgoblin', floor: 2, score: 12000 },
  { name: 'Penjaga Gerbang', vessel: 'Goblin Bayangan', floor: 1, score: 4000 },
];

export interface ActiveRunCheckpoint {
  vesselId: VesselId;
  inheritedSkillId: string | null;
  blessingId: string;
  floor: number;
  room: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  potions: number;
  ultCharge: number;
  gold: number;
  shardsEarned: number;
  bankedShards: number;
  score: number;
  totalKills: number;
  runLevel: number;
  runXp: number;
  xpToNext: number;
  runElapsedSec: number;
  shopAtkBonus: number;
  shopCounts: Record<string, number>;
  endlessMode: boolean;
  acquiredCards: string[];
  savedAt: number;
}

const CHECKPOINT_KEY = 'dragon_reincarnation_active_run_v3';

export function saveActiveRunCheckpoint(cp: ActiveRunCheckpoint): void {
  try {
    localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(cp));
  } catch {
    // ignore
  }
}

export function loadActiveRunCheckpoint(): ActiveRunCheckpoint | null {
  try {
    const raw = localStorage.getItem(CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveRunCheckpoint;
    if (!parsed || typeof parsed.floor !== 'number' || !VESSELS[parsed.vesselId]) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveRunCheckpoint(): void {
  try {
    localStorage.removeItem(CHECKPOINT_KEY);
  } catch {
    // ignore
  }
}
