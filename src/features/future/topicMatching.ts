import type { Lesson } from '../../lib/schema'

const topics = [
  { words:['photosynth','fotosintez','chlorophyll','chlorophyl','clorofil','stomata','stomate','stomatel'], fields:[
    {code:'26.01',name:'Biology'},{code:'26.03',name:'Botany / Plant Biology'},{code:'26.02',name:'Biochemistry'},
  ]},
  { words:['water cycle','circuitul apei','cycle de l eau','evaporat','evaporar','condens'], fields:[
    {code:'30.41',name:'Environmental Geosciences'},{code:'14.14',name:'Environmental Engineering'},{code:'40.06',name:'Earth Sciences'},
  ]},
  { words:['volcano','volcan','vulcan','magma','lava','lave'], fields:[
    {code:'40.06',name:'Geological and Earth Sciences'},{code:'14.39',name:'Geological / Geophysical Engineering'},{code:'30.41',name:'Environmental Geosciences'},
  ]},
]
export type StudyField={code:string,name:string}
const normalize=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ')
export function matchFields(lesson:Pick<Lesson,'title'|'glossary'>):StudyField[]{
  const query=normalize([lesson.title,...lesson.glossary.map(item=>item.term)].join(' '))
  const matches=topics.flatMap(topic=>topic.words.some(word=>query.includes(word))?topic.fields:[])
  return [...new Map(matches.map(field=>[field.code,field])).values()].slice(0,3)
}
