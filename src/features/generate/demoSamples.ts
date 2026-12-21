import { lessonSchema } from '../../lib/schema'
import { samples, type Sample } from './samples'

// Original short English passages, with independently authored questions.
// The illustrations are the existing topic illustrations, not uploaded pages.
export const demoSamples: Sample[] = [
  {
    key: 'water',
    sourceText: 'A puddle on a sunny playground slowly becomes smaller. Sunlight warms the water, and some liquid water changes into invisible water vapor. This change is evaporation. When moist air rises and cools, vapor can change into tiny liquid droplets. This is condensation. Many droplets together form a cloud. When droplets grow heavy enough, they fall as rain. Snow is also precipitation. Some water soaks into the ground, while some flows into rivers, lakes and seas. Collected water can evaporate again. This repeating movement of water is the water cycle.',
    lesson: lessonSchema.parse({
      schemaVersion: 1, source: { kind: 'image' }, lang: 'en',
      createdAt: '2026-12-21T00:00:00Z',
      id:'61f297564a4c9ef0f9e187ad16b316c47b2a8f67fb6db19ae94aba09e39fb60c',
      title: 'The water cycle',
      summary: 'Water moves between the ground and the atmosphere in a repeating cycle. Sunlight supplies energy that can turn liquid water in a puddle into invisible vapor through evaporation. When moist air rises and cools, vapor condenses to form tiny water droplets. Many droplets together form a cloud. Rain falls when droplets become heavy enough, and snow is another kind of precipitation. Some water soaks into the ground while some runs into rivers, lakes and seas. Collected water can evaporate again, continuing the cycle.',
      glossary: [
        { term: 'Evaporation', definition: 'Liquid water changing into water vapor.' },
        { term: 'Condensation', definition: 'Water vapor changing into liquid droplets as it cools.' },
        { term: 'Precipitation', definition: 'Water falling from clouds as rain or snow.' },
      ],
      questions: [
        {id:'q1', prompt:'What warms the puddle in the passage?', options:['Sunlight','Snow','Clouds','Rivers'], correctIndex:0, explanation:'Sunlight supplies energy that warms the puddle.'},
        {id:'q2', prompt:'What does liquid water become during evaporation?', options:['Ice crystals','Water vapor','Soil','Rain'], correctIndex:1, explanation:'Evaporation changes some liquid water into invisible vapor.'},
        {id:'q3', prompt:'What is the change from vapor to tiny liquid droplets called?', options:['Collection','Precipitation','Condensation','Evaporation'], correctIndex:2, explanation:'Cooling moist air can cause vapor to condense into droplets.'},
        {id:'q4', prompt:'Which pair contains two examples of precipitation?', options:['Clouds and vapor','Rivers and lakes','Soil and seas','Rain and snow'], correctIndex:3, explanation:'Both rain and snow fall from clouds.'},
        {id:'q5', prompt:'How can collected water begin the cycle again?', options:['By evaporating','By staying in the sea forever','By becoming soil','By stopping sunlight'], correctIndex:0, explanation:'Collected water can evaporate again.'},
      ],
    }),
  },
  samples[1],
  {
    key: 'volcano',
    sourceText: 'A volcano can carry molten rock from deep inside Earth toward the surface. Underground, this hot material is called magma. It can collect in a chamber and rise through a passage called a vent. When magma reaches the surface, it is called lava. Lava may flow down the side of a volcano and cool into solid rock. An explosive eruption can also throw tiny particles of rock and volcanic glass into the air. These particles are volcanic ash. A crater is a bowl-shaped depression that can form near a volcanic vent.',
    lesson: lessonSchema.parse({
      schemaVersion: 1, source: { kind: 'image' }, lang: 'en',
      createdAt: '2026-12-21T00:00:00Z',
      id:'5ec64e1b64d7b84a7852301d2dedb2eee73d1071f5b34d827c257452d7604fbf',
      title: 'How volcanoes work',
      summary: 'A volcano provides a path for molten rock to move toward Earth’s surface. Molten rock beneath the surface is called magma, and it can collect in a chamber before rising through a vent. When the magma reaches the surface it is called lava. Lava can flow down the side of a volcano and cool into solid rock. Explosive eruptions can also send small pieces of rock and volcanic glass into the air as volcanic ash. A crater is a bowl-shaped depression that can form near a vent.',
      glossary: [
        { term: 'Magma', definition: 'Molten rock beneath Earth’s surface.' },
        { term: 'Vent', definition: 'A passage through which magma can rise.' },
        { term: 'Lava', definition: 'Molten rock that has reached the surface.' },
        { term: 'Volcanic ash', definition: 'Tiny particles of rock and volcanic glass from an eruption.' },
      ],
      questions: [
        {id:'q1', prompt:'What is molten rock called beneath Earth’s surface?', options:['Ash','Magma','Rain','Lava'], correctIndex:1, explanation:'Underground molten rock is called magma.'},
        {id:'q2', prompt:'Which passage allows magma to rise?', options:['A river','A cloud','A vent','A glacier'], correctIndex:2, explanation:'Magma can rise toward the surface through a vent.'},
        {id:'q3', prompt:'What is magma called once it reaches the surface?', options:['Lava','Ash','A chamber','A crater'], correctIndex:0, explanation:'Molten rock at the surface is called lava.'},
        {id:'q4', prompt:'What happens when lava cools into solid material?', options:['It turns into snow','It becomes a cloud','It disappears','It forms solid rock'], correctIndex:3, explanation:'Cooling lava solidifies into rock.'},
        {id:'q5', prompt:'Which material can be thrown into the air as volcanic ash?', options:['Water droplets alone','Tiny pieces of rock and volcanic glass','Leaves','Liquid seawater'], correctIndex:1, explanation:'Volcanic ash consists of tiny rock and volcanic glass particles.'},
      ],
    }),
  },
]

export const allSamples = [...demoSamples, ...samples.filter(sample => sample.lesson.lang !== 'en')]
