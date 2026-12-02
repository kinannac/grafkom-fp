
const NUTRI_CANTALOUPE = {
  basis: 'per 100 g (perkiraan)',
  source: 'Perkiraan dari USDA FoodData Central, cantaloupe raw. Verifikasi sebelum publikasi.',
  kalori: 34, karbohidrat: 8.2, gula: 7.9, serat: 0.9, protein: 0.8, vitaminC: 36.7, kalium: 267,
};
const NUTRI_HONEYDEW = {
  basis: 'per 100 g (perkiraan)',
  source: 'Perkiraan dari USDA FoodData Central, honeydew raw. Verifikasi sebelum publikasi.',
  kalori: 36, karbohidrat: 9.1, gula: 8.1, serat: 0.8, protein: 0.5, vitaminC: 18, kalium: 267,
};

export const NUTRI_LABELS = {
  kalori: 'Energi (kkal)',
  karbohidrat: 'Karbohidrat (g)',
  gula: 'Gula (g)',
  serat: 'Serat (g)',
  protein: 'Protein (g)',
  vitaminC: 'Vitamin C (mg)',
  kalium: 'Kalium (mg)',
};

const GENERIC_FUN = [
  'Melon termasuk famili Cucurbitaceae, satu keluarga dengan timun dan semangka.',
  'Secara botani, melon termasuk buah berry tipe pepo.',
  'TODO: fun fact khusus varietas ini.',
];

export const VARIETIES = [
  {
    id: 'the-blues',
    name: 'The Blues',
    skin: '#cbdaca',
    skinDark: '#325e2c',
    flesh: '#d9e8a6',
    pattern: 'net',
    desc: 'TODO: deskripsi The Blues.',
    traits: {
      Asal: 'TODO',
      Kulit: 'Hijau kebiruan, jaring halus',
      Daging: 'TODO',
      Brix: 'TODO',
      'Umur panen': 'TODO',
    },
    nutrition: NUTRI_HONEYDEW,
    funFacts: GENERIC_FUN,
  },
  {
    id: 'dalmatian',
    name: 'Dalmatian',
    skin: '#e8e2c8',
    skinDark: '#b9b08f',
    flesh: '#f0c896',
    pattern: 'spots',
    desc: 'TODO: deskripsi Dalmatian. Sumber belum terverifikasi.',
    traits: {
      Asal: 'TODO',
      Kulit: 'Krem dengan bercak hijau',
      Daging: 'TODO',
      Brix: 'TODO',
      'Umur panen': 'TODO',
    },
    nutrition: NUTRI_CANTALOUPE,
    funFacts: GENERIC_FUN,
  },
  {
    id: 'inthanon',
    name: 'Inthanon',
    skin: '#e5a13a',
    skinDark: '#b8741c',
    flesh: '#f79a4a',
    pattern: 'smooth',
    desc: 'TODO: deskripsi Inthanon.',
    traits: {
      Asal: 'TODO',
      Kulit: 'Kuning-oranye, jaring tipis',
      Daging: 'Oranye',
      Brix: 'TODO',
      'Umur panen': 'TODO',
    },
    nutrition: NUTRI_CANTALOUPE,
    funFacts: GENERIC_FUN,
  },
  {
    id: 'honey-globe',
    name: 'Honey Globe',
    skin: '#f2e9b8',
    skinDark: '#cdbf7a',
    flesh: '#d7eb9a',
    pattern: 'smooth',
    desc: 'TODO: deskripsi Honey Globe.',
    traits: {
      Asal: 'TODO',
      Kulit: 'Krem, hampir mulus',
      Daging: 'Hijau pucat',
      Brix: 'TODO',
      'Umur panen': 'TODO',
    },
    nutrition: NUTRI_HONEYDEW,
    funFacts: GENERIC_FUN,
  },
];
