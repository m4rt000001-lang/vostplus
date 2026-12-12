/**
 * VOST+ — Configuration Supabase & Constantes globales
 * Remplacez SUPABASE_URL et SUPABASE_ANON_KEY par vos identifiants Supabase
 * (Project Settings > API dans votre tableau de bord Supabase).
 * ⚠️ N'utilisez JAMAIS la clé service_role ici (uniquement la clé anon/public).
 */
window.VOST_CONFIG = {
  SUPABASE_URL: 'https://oxpikbuuarujurrovqpm.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_9zeLV8ytDIWJ8hIo61qGBQ_dlRFSpFg',

  LANGUAGES: [
    { code: 'ENG', label: 'English (ENG)' },
    { code: 'ESP', label: 'Español (ESP)' },
    { code: 'FRA', label: 'Français (FRA)' }
  ],

  PRIMARY_CATEGORIES: [
    'Comédie',
    'Drame',
    'Action',
    'Aventure',
    'Thriller',
    'Animation',
    'Horreur',
    'Crime'
  ],

  EXTRA_CATEGORIES: [
    'Science-Fiction',
    'Fantastique',
    'Historique',
    'Romance',
    'Documentaire',
    'Mystère',
    'Biographie',
    'Guerre'
  ],

  PRIMARY_FRANCHISES: [
    'Marvel',
    'DC',
    'Star Wars',
    'Disney',
    'Pixar',
    'Netflix'
  ],

  EXTRA_FRANCHISES: [
    'Apple TV+',
    'HBO',
    'Prime Video',
    'A24'
  ]
};

/**
 * Données de démonstration publiques (métadonnées uniquement, AUCUN lien iframe).
 * Affichées uniquement tant que SUPABASE_URL / SUPABASE_ANON_KEY ne sont pas renseignés.
 */
(function attachDemoPreview() {
  function svgPoster(title, c1, c2, badge) {
    const safeTitle = String(title).replace(/[<>&"']/g, '');
    const safeBadge = String(badge).replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </linearGradient>
      </defs>
      <rect width="400" height="600" fill="url(#g)"/>
      <circle cx="320" cy="110" r="140" fill="#E91E63" opacity="0.16"/>
      <rect x="28" y="28" width="76" height="28" rx="14" fill="#0B0B0F" opacity="0.72"/>
      <text x="66" y="47" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="700">${safeBadge}</text>
      <text x="200" y="340" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="30" font-weight="800">${safeTitle}</text>
      <rect x="150" y="365" width="100" height="4" rx="2" fill="#E91E63"/>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function svgBackdrop(title, c1, c2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
      <defs>
        <radialGradient id="rg" cx="65%" cy="35%" r="65%">
          <stop offset="0%" stop-color="${c2}"/>
          <stop offset="65%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="#0B0B0F"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#rg)"/>
      <circle cx="1100" cy="300" r="360" fill="#E91E63" opacity="0.14"/>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  window.VOST_DEMO_MEDIA = [
    {
      id: 'demo-the-odyssey',
      title: 'The Odyssey',
      type: 'film',
      language: 'ENG',
      release_year: 2026,
      duration_info: '2h13',
      synopsis: "Ulysse, roi d'Ithaque, entreprend un périple périlleux pour regagner son royaume après la guerre de Troie. Alors qu'ils traversent la Méditerranée, son équipage affronte créatures mythiques et tempêtes.",
      poster_url: svgPoster('THE ODYSSEY', '#1A1C2C', '#4A1D24', 'ENG'),
      backdrop_url: svgBackdrop('THE ODYSSEY', '#241418', '#9A4322'),
      is_featured: true,
      is_new: true,
      categories: ['Action', 'Aventure', 'Drame'],
      franchises: [],
      created_at: '2026-12-10T12:00:00Z'
    },
    {
      id: 'demo-coco',
      title: 'Coco',
      type: 'film',
      language: 'ESP',
      release_year: 2017,
      duration_info: '1h50',
      synopsis: "Miguel rêve de devenir musicien malgré l'interdiction ancestrale de sa famille et se retrouve projeté au Pays des Morts.",
      poster_url: svgPoster('COCO', '#2E1065', '#B91C1C', 'ESP'),
      backdrop_url: svgBackdrop('COCO', '#2E1065', '#C2410C'),
      is_featured: true,
      is_new: false,
      categories: ['Animation', 'Aventure', 'Comédie'],
      franchises: ['Disney', 'Pixar'],
      created_at: '2026-12-09T12:00:00Z'
    },
    {
      id: 'demo-menteurs-parfaits',
      title: 'Menteurs Parfaits',
      type: 'film',
      language: 'ESP',
      release_year: 2026,
      duration_info: '1h46',
      synopsis: "Jude découvre les secrets de la famille la plus influente de son campus après une soirée qui tourne au drame.",
      poster_url: svgPoster('MENTEURS', '#1F2937', '#7C2D12', 'ESP'),
      backdrop_url: svgBackdrop('MENTEURS', '#1F2937', '#7C2D12'),
      is_featured: false,
      is_new: true,
      categories: ['Drame', 'Thriller'],
      franchises: ['Prime Video'],
      created_at: '2026-12-08T12:00:00Z'
    },
    {
      id: 'demo-joker',
      title: 'Joker',
      type: 'film',
      language: 'ENG',
      release_year: 2019,
      duration_info: '2h02',
      synopsis: "À Gotham City, Arthur Fleck, comédien raté et marginalisé, bascule peu à peu dans la folie et devient le Joker.",
      poster_url: svgPoster('JOKER', '#451A03', '#7F1D1D', 'ENG'),
      backdrop_url: svgBackdrop('JOKER', '#451A03', '#991B1B'),
      is_featured: false,
      is_new: false,
      categories: ['Drame', 'Crime', 'Thriller'],
      franchises: ['DC'],
      created_at: '2026-12-07T12:00:00Z'
    },
    {
      id: 'demo-societe-neiges',
      title: 'Le Cercle des Neiges',
      type: 'film',
      language: 'ESP',
      release_year: 2023,
      duration_info: '2h25',
      synopsis: "En 1972, un vol transportant une équipe de rugby s'écrase dans la cordillère des Andes. Les survivants doivent s'entraider dans des conditions extrêmes.",
      poster_url: svgPoster('NEIGES', '#0F172A', '#0369A1', 'ESP'),
      backdrop_url: svgBackdrop('NEIGES', '#0F172A', '#0284C7'),
      is_featured: false,
      is_new: false,
      categories: ['Drame', 'Aventure', 'Historique'],
      franchises: ['Netflix'],
      created_at: '2026-12-06T12:00:00Z'
    },
    {
      id: 'demo-barbie',
      title: 'Barbie',
      type: 'film',
      language: 'ENG',
      release_year: 2023,
      duration_info: '1h54',
      synopsis: "Expulsée de Barbieland, Barbie part explorer le monde réel avec Ken pour comprendre le sens de sa propre existence.",
      poster_url: svgPoster('BARBIE', '#831843', '#DB2777', 'ENG'),
      backdrop_url: svgBackdrop('BARBIE', '#831843', '#EC4899'),
      is_featured: false,
      is_new: false,
      categories: ['Comédie', 'Aventure', 'Fantastique'],
      franchises: [],
      created_at: '2026-12-05T12:00:00Z'
    },
    {
      id: 'demo-small-axe',
      title: 'Small Axe',
      type: 'serie',
      language: 'ENG',
      release_year: 2020,
      duration_info: '5 épisodes',
      synopsis: "Anthologie retraçant les luttes et la résilience de la communauté antillaise à Londres entre les années 1960 et 1980.",
      poster_url: svgPoster('SMALL AXE', '#1E293B', '#334155', 'ENG'),
      backdrop_url: svgBackdrop('SMALL AXE', '#1E293B', '#475569'),
      is_featured: false,
      is_new: false,
      categories: ['Drame', 'Historique'],
      franchises: [],
      created_at: '2026-12-04T12:00:00Z'
    },
    {
      id: 'demo-gign',
      title: 'GIGN',
      type: 'serie',
      language: 'FRA',
      release_year: 2026,
      duration_info: '6 épisodes',
      synopsis: "Immersion au cœur des opérations de l'unité d'élite française face à des prises d'otages à haut risque.",
      poster_url: svgPoster('GIGN', '#083344', '#164E63', 'FRA'),
      backdrop_url: svgBackdrop('GIGN', '#083344', '#155E75'),
      is_featured: true,
      is_new: true,
      categories: ['Action', 'Thriller', 'Crime'],
      franchises: ['Netflix'],
      created_at: '2026-12-03T12:00:00Z'
    },
    {
      id: 'demo-defendre-jacob',
      title: 'Défendre Jacob',
      type: 'serie',
      language: 'ENG',
      release_year: 2020,
      duration_info: '8 épisodes',
      synopsis: "Un procureur voit son monde s'effondrer lorsque son fils de 14 ans est accusé du meurtre d'un camarade de classe.",
      poster_url: svgPoster('JACOB', '#18181B', '#3F3F46', 'ENG'),
      backdrop_url: svgBackdrop('JACOB', '#18181B', '#52525B'),
      is_featured: false,
      is_new: false,
      categories: ['Drame', 'Thriller', 'Crime'],
      franchises: ['Apple TV+'],
      created_at: '2026-12-02T12:00:00Z'
    },
    {
      id: 'demo-en-place',
      title: 'En Place',
      type: 'serie',
      language: 'FRA',
      release_year: 2023,
      duration_info: '12 épisodes',
      synopsis: "Éducateur en banlieue parisienne, Stéphane Blé se retrouve propulsé contre toute attente dans la course à l'Élysée.",
      poster_url: svgPoster('EN PLACE', '#1E1B4B', '#991B1B', 'FRA'),
      backdrop_url: svgBackdrop('EN PLACE', '#1E1B4B', '#B91C1C'),
      is_featured: false,
      is_new: false,
      categories: ['Comédie'],
      franchises: ['Netflix'],
      created_at: '2026-12-01T12:00:00Z'
    },
    {
      id: 'demo-pan-am',
      title: 'PAN AM',
      type: 'serie',
      language: 'ENG',
      release_year: 2011,
      duration_info: '14 épisodes',
      synopsis: "Dans les années 1960, le quotidien glamour et les secrets d'espionnage d'un équipage de la mythique compagnie Pan Am.",
      poster_url: svgPoster('PAN AM', '#172554', '#1D4ED8', 'ENG'),
      backdrop_url: svgBackdrop('PAN AM', '#172554', '#2563EB'),
      is_featured: false,
      is_new: false,
      categories: ['Drame', 'Historique'],
      franchises: [],
      created_at: '2026-11-30T12:00:00Z'
    },
    {
      id: 'demo-oasis',
      title: 'Oasis',
      type: 'serie',
      language: 'ESP',
      release_year: 2026,
      duration_info: '8 épisodes',
      synopsis: "Au cœur d'un complexe hôtelier luxueux de Tenerife, la disparition d'une influenceuse révèle les tensions du groupe.",
      poster_url: svgPoster('OASIS', '#701A75', '#DB2777', 'ESP'),
      backdrop_url: svgBackdrop('OASIS', '#701A75', '#E91E63'),
      is_featured: false,
      is_new: true,
      categories: ['Drame', 'Thriller', 'Mystère'],
      franchises: [],
      created_at: '2026-11-29T12:00:00Z'
    }
  ];
})();
