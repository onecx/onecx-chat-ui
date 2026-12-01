import { z } from 'zod'
import { ChatSearchCriteria as _ChatSearchCriteria, ChatType } from 'src/app/shared/generated'

export const chatSearchCriteriasSchema = z.object({
  type: z
    .string()
    .transform((v) => v as ChatType)
    .optional(),
  topic: z.string().optional(),
  participant: z.string().optional(),
  appId: z.string().optional()
} satisfies Partial<Record<keyof _ChatSearchCriteria, z.ZodType>>)

export type ChatSearchCriteria = z.infer<typeof chatSearchCriteriasSchema>
