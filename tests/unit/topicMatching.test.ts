import { describe,it,expect } from 'vitest'
import { matchFields } from '../../src/features/future/topicMatching'

describe('local academic topic suggestions',()=>{
  it.each(['Photosynthesis','Fotosinteză','Photosynthèse'])('maps %s',title=>{
    expect(matchFields({title,glossary:[]}).map(f=>f.code)).toEqual(['26.01','26.03','26.02'])
  })
  it.each(['Water cycle','Circuitul apei','Cycle de l’eau'])('maps %s',title=>{
    expect(matchFields({title,glossary:[]}).map(f=>f.code)).toEqual(['30.41','14.14','40.06'])
  })
  it.each(['Volcanoes','Vulcani','Volcans'])('maps %s',title=>{
    expect(matchFields({title,glossary:[]}).map(f=>f.code)).toEqual(['40.06','14.39','30.41'])
  })
  it('uses glossary, deduplicates and caps results',()=>{
    const fields=matchFields({title:'Water cycle and volcanoes',glossary:[{term:'Evaporare',definition:'Water'}]})
    expect(fields).toHaveLength(3)
    expect(new Set(fields.map(f=>f.code)).size).toBe(3)
    expect(matchFields({title:'Notes',glossary:[{term:'clorofilă',definition:'Pigment'}]})).toHaveLength(3)
    expect(matchFields({title:'Unrelated text',glossary:[]})).toEqual([])
  })
})
