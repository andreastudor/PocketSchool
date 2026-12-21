import { z } from 'zod'

export const degreeSchema = z.enum(['bachelors','associates','masters'])
export type Degree = z.infer<typeof degreeSchema>
const text = z.string().min(1).max(500)
const id = z.string().regex(/^\d{6}$/)
const basisSchema = z.object({
  source: z.enum(['school_major','school_major_modeled','school_equivalent_major','national_major','school_all_majors','default']),
  data_year: z.number().int().nullable().optional(),
  projected_to_year: z.number().int().nullable().optional(),
  equivalent_major_name: text.optional(),
})
export const majorSchema = z.object({
  cip_code: z.string().regex(/^\d{2}\.\d{2}$/), name: text,
  at_school: z.boolean().optional(),
  pay: z.object({ amount: z.number().finite().nonnegative().optional(), basis: basisSchema.optional() }).optional(),
})
export const majorsSchema = z.array(majorSchema).max(2000)
export const collegesSchema = z.array(z.object({
  unit_id: id, name: text, city: z.string().max(200), state: z.string().regex(/^[A-Z]{2}$/),
  degrees: z.array(degreeSchema).max(3),
})).max(10000)
export const programsSchema = z.object({
  college: z.object({ unit_id:id, name:text }), degree_type:degreeSchema, majors:majorsSchema,
})
export type Major = z.infer<typeof majorSchema>
export type College = z.infer<typeof collegesSchema>[number]
export const operationSchema = z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('majors'),degree:degreeSchema}),
  z.strictObject({op:z.literal('colleges'),state:z.string().regex(/^[A-Z]{2}$/)}),
  z.strictObject({op:z.literal('programs'),college:id,degree:degreeSchema}),
])
export type Operation = z.infer<typeof operationSchema>
