import { lessonSchema, type Lesson } from '../../lib/schema.js'

export type Sample = {
  key: 'water' | 'plants' | 'volcano'
  sourceText: string
  lesson: Lesson
}

// Authored examples and their original page text. No model or upload is involved.
export const samples: Sample[] = [
  {
    key: 'water',
    sourceText: `Unde ajunge apa dintr-o baltă care se micșorează într-o zi însorită? Energia primită de la Soare încălzește apa. La suprafața bălții, o parte din apa lichidă se transformă în vapori invizibili. Acest proces se numește evaporare și are loc și la suprafața lacurilor, a râurilor și a mărilor.

Când aerul umed urcă, se răcește. Dacă se răcește suficient, o parte din vaporii de apă se transformă în picături foarte mici. Procesul se numește condensare. Multe astfel de picături formează un nor. În nor se pot forma și cristale de gheață.

Pe măsură ce picăturile se unesc și cresc, pot cădea sub formă de ploaie. Ploaia și ninsoarea sunt exemple de precipitații. O parte din apa ajunsă pe pământ pătrunde în sol. Restul se poate scurge la suprafață spre râuri, lacuri și mări. Acolo apa se adună și se poate evapora din nou.`,
    lesson: lessonSchema.parse({
      schemaVersion: 1,
      source: { kind: 'image' },
      createdAt: '2026-12-20T22:24:00Z',
      id: '42e15549498cd802f14ed0b20492c5fd51dbf2c1df8028e074d0a070fab94129',
      lang: 'ro',
      title: 'Circuitul apei',
      summary: 'Apa dintr-o baltă poate ajunge într-un nor. Soarele încălzește apa, iar prin evaporare o parte din ea trece în aer sub formă de vapori invizibili. Când aerul umed urcă și se răcește suficient, vaporii se condensează în picături mici care formează nori. Picăturile se pot uni și pot cădea sub formă de ploaie. Ploaia și ninsoarea sunt precipitații. La sol, o parte din apă se infiltrează, iar alta se scurge spre râuri, lacuri și mări. De aici, prin evaporare, circuitul poate continua.',
      glossary: [
        { term: 'Evaporare', definition: 'Trecerea apei lichide în vapori la suprafața apei.' },
        { term: 'Condensare', definition: 'Transformarea vaporilor de apă în picături de apă lichidă.' },
        { term: 'Precipitații', definition: 'Apa care cade din nori, de exemplu sub formă de ploaie sau ninsoare.' },
        { term: 'Infiltrare', definition: 'Pătrunderea apei în sol.' },
      ],
      questions: [
        {
          id: 'q1',
          prompt: 'Ce încălzește apa din baltă în exemplul de pe pagină?',
          options: ['Vântul', 'Soarele', 'Ploaia', 'Solul'],
          correctIndex: 1,
          explanation: 'Apa din baltă primește energie de la Soare și se încălzește.',
        },
        {
          id: 'q2',
          prompt: 'În ce se transformă apa lichidă atunci când se evaporă?',
          options: ['Picături de ploaie', 'Cristale de gheață', 'Fulgi de zăpadă', 'Vapori invizibili'],
          correctIndex: 3,
          explanation: 'Prin evaporare, apa trece de la suprafața bălții în aer sub formă de vapori invizibili.',
        },
        {
          id: 'q3',
          prompt: 'Ce se formează prin condensarea vaporilor când aerul umed se răcește suficient?',
          options: ['Picături mici de apă', 'Vapori noi', 'Bule de aer', 'Fire de praf'],
          correctIndex: 0,
          explanation: 'Prin condensare, vaporii redevin apă lichidă. Multe picături mici pot forma un nor.',
        },
        {
          id: 'q4',
          prompt: 'Care pereche conține două forme de precipitații?',
          options: ['Ploaie și evaporare', 'Ninsoare și condensare', 'Ploaie și ninsoare', 'Evaporare și condensare'],
          correctIndex: 2,
          explanation: 'Atât ploaia, cât și ninsoarea aduc apă din nori pe pământ.',
        },
        {
          id: 'q5',
          prompt: 'Unde se poate aduna apa care se scurge la suprafața pământului?',
          options: ['În norii de deasupra solului', 'În râuri, lacuri și mări', 'În vaporii din aer', 'În cristalele din nori'],
          correctIndex: 1,
          explanation: 'Apa se poate scurge spre râuri, lacuri și mări. De acolo se poate evapora din nou.',
        },
      ],
    }),
  },
  {
    key: 'plants',
    sourceText: `How does a plant make the sugars it needs to grow? Follow a drop of water from the soil. The roots absorb water, and tubes inside the stem carry it up to the leaves. A second ingredient arrives from the air. Carbon dioxide enters through tiny pores on the surface of a leaf. These pores are called stomata.

Inside the leaf, many cells contain small structures called chloroplasts. A green pigment called chlorophyll in the chloroplasts absorbs light. The plant uses energy from this light to make sugars from water and carbon dioxide. This process is called photosynthesis.

Oxygen is released during photosynthesis and can leave the leaf through the stomata. The plant uses some of the sugars to build new tissue. It can also turn some of the sugar into starch and store it for later use.`,
    lesson: lessonSchema.parse({
      schemaVersion: 1,
      source: { kind: 'image' },
      createdAt: '2026-12-20T22:24:00Z',
      id: 'bd9456d5a8e490475312f7e4b308e503e30822c78b7bcf1a97b5a1e68c4bf5e8',
      lang: 'en',
      title: 'Photosynthesis',
      summary: 'A plant needs water, carbon dioxide and light to make sugars by photosynthesis. Roots take up water from the soil, and the stem carries it to the leaves. Carbon dioxide enters a leaf through tiny pores called stomata. Inside the leaf, chlorophyll absorbs light in structures called chloroplasts. Energy from that light powers sugar production. Oxygen is released and can pass out through the stomata. The plant can use the sugars to grow new tissue or turn them into starch to store for later.',
      glossary: [
        { term: 'Photosynthesis', definition: 'The process plants use to make sugars from water and carbon dioxide using light energy.' },
        { term: 'Stomata', definition: 'Tiny pores on a leaf through which gases can pass.' },
        { term: 'Chloroplasts', definition: 'Structures inside many leaf cells that contain chlorophyll.' },
        { term: 'Chlorophyll', definition: 'A green pigment that absorbs light.' },
        { term: 'Starch', definition: 'A substance plants make from sugar and store for later use.' },
      ],
      questions: [
        {
          id: 'q1',
          prompt: 'Which route does water take from the soil to a leaf?',
          options: ['Stem → roots → leaf', 'Leaf → roots → stem', 'Roots → stem → leaf', 'Roots → leaf → stem'],
          correctIndex: 2,
          explanation: 'Roots absorb water from the soil. Tubes inside the stem carry it up to the leaves.',
        },
        {
          id: 'q2',
          prompt: 'How does carbon dioxide from the air enter the leaf?',
          options: ['Through the stomata', 'Through the roots', 'Through the stem tubes', 'Through the flower petals'],
          correctIndex: 0,
          explanation: 'Stomata are tiny pores on the surface of a leaf that let carbon dioxide enter.',
        },
        {
          id: 'q3',
          prompt: 'What does chlorophyll do inside a chloroplast?',
          options: ['Stores starch', 'Carries water', 'Opens pores', 'Absorbs light'],
          correctIndex: 3,
          explanation: 'Chlorophyll absorbs the light that supplies energy for sugar production.',
        },
        {
          id: 'q4',
          prompt: 'Which gas can leave the leaf as a product of photosynthesis?',
          options: ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Hydrogen'],
          correctIndex: 1,
          explanation: 'Photosynthesis releases oxygen, which can pass out through the stomata.',
        },
        {
          id: 'q5',
          prompt: 'What can a plant make from sugar to store for later use?',
          options: ['Water', 'Carbon dioxide', 'Starch', 'Oxygen'],
          correctIndex: 2,
          explanation: 'The plant can turn some of the sugar into starch instead of using it immediately for growth.',
        },
      ],
    }),
  },
  {
    key: 'volcano',
    sourceText: `Après une éruption, une coulée de roche sombre recouvre parfois le flanc d’un volcan. Comment cette roche est-elle arrivée là ? Pour le comprendre, suivons le trajet du magma, un mélange qui contient de la roche fondue et des gaz sous la surface de la Terre.

Le magma peut s’accumuler dans un réservoir souterrain. Il peut ensuite remonter vers la surface par un conduit appelé cheminée. Au sommet du volcan, on observe souvent une dépression en forme de bol. C’est le cratère.

Quand le magma atteint la surface, on l’appelle lave. Une lave fluide peut couler le long des pentes du volcan. En refroidissant, elle se solidifie et forme de la roche. Lors d’une éruption explosive, le volcan peut aussi projeter de très petits fragments de roche et de verre volcanique. Ces particules, appelées cendres volcaniques, peuvent être transportées au loin par le vent.`,
    lesson: lessonSchema.parse({
      schemaVersion: 1,
      source: { kind: 'image' },
      createdAt: '2026-12-20T22:24:00Z',
      id: '354a232fccb7d6520ab4479f9c90124d6d90cdb78485d66f9d387a43e7ef31fc',
      lang: 'fr',
      title: 'Les volcans',
      summary: 'Sous la surface de la Terre, le magma contient de la roche fondue et des gaz. Il peut se rassembler dans un réservoir et remonter par la cheminée du volcan. Au sommet, on trouve souvent un cratère en forme de bol. Une fois à la surface, le magma prend le nom de lave. La lave peut couler sur les pentes puis refroidir et former de la roche solide. Une éruption explosive peut aussi libérer des cendres, de petits fragments de roche et de verre volcanique que le vent peut emporter.',
      glossary: [
        { term: 'Magma', definition: 'Mélange contenant de la roche fondue et des gaz sous la surface de la Terre.' },
        { term: 'Cheminée', definition: 'Conduit par lequel le magma peut remonter.' },
        { term: 'Cratère', definition: 'Dépression en forme de bol souvent située au sommet du volcan.' },
        { term: 'Lave', definition: 'Nom donné au magma lorsqu’il atteint la surface.' },
        { term: 'Cendres volcaniques', definition: 'Très petits fragments de roche et de verre volcanique projetés lors d’une éruption.' },
      ],
      questions: [
        {
          id: 'q1',
          prompt: 'Par quel conduit le magma peut-il remonter vers la surface ?',
          options: ['La cheminée', 'Le réservoir', 'Le cratère', 'Le flanc'],
          correctIndex: 0,
          explanation: 'Le magma peut quitter le réservoir souterrain et remonter par la cheminée du volcan.',
        },
        {
          id: 'q2',
          prompt: 'Quelle partie du volcan ressemble souvent à un bol au sommet ?',
          options: ['La coulée', 'La cheminée', 'Le cratère', 'Le réservoir'],
          correctIndex: 2,
          explanation: 'Le cratère est une dépression en forme de bol souvent visible au sommet.',
        },
        {
          id: 'q3',
          prompt: 'Comment appelle-t-on le magma qui atteint la surface ?',
          options: ['La cendre', 'La lave', 'La roche solide', 'La vapeur'],
          correctIndex: 1,
          explanation: 'Le magma prend le nom de lave dès son arrivée à la surface.',
        },
        {
          id: 'q4',
          prompt: 'Comment une coulée de lave devient-elle de la roche solide ?',
          options: ['En se mélangeant aux cendres', 'En remontant dans la cheminée', 'En se réchauffant', 'En refroidissant'],
          correctIndex: 3,
          explanation: 'La lave qui coule sur le flanc du volcan se solidifie en refroidissant.',
        },
        {
          id: 'q5',
          prompt: 'De quoi les cendres volcaniques sont-elles constituées ?',
          options: ['De gouttes d’eau', 'De gaz seuls', 'De fragments de roche et de verre volcanique', 'De morceaux de bois brûlé'],
          correctIndex: 2,
          explanation: 'Une éruption explosive peut projeter de très petits fragments de roche et de verre volcanique dans l’air.',
        },
      ],
    }),
  },
]
