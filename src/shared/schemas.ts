import { z } from 'zod';

export const ItemOperationSchema = z.object({
  action: z.enum(['set', 'add', 'remove', 'split']),
  targetName: z.string().min(1),
  productId: z.string().nullable().optional(),
  quantity: z.number().nonnegative().optional(),
  variant: z.string().optional(),
  toppings: z.array(z.string()).optional(),
  productionStatus: z.enum(['new_production', 'in_stock', 'unknown']).optional(),
  unitSellingPriceNetEur: z.number().nonnegative().nullable().optional(),
  splitInto: z
    .array(
      z.object({
        name: z.string().min(1),
        productId: z.string().nullable().optional(),
        quantity: z.number().positive(),
        variant: z.string().optional(),
        toppings: z.array(z.string()).optional()
      })
    )
    .optional(),
  notes: z.string().optional()
});

export const OrderInfoPatchSchema = z.object({
  title: z.string().optional(),
  customerName: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  dueTime: z.string().nullable().optional(),
  fulfillment: z.enum(['pickup', 'delivery']).nullable().optional(),
  deliveryCostEur: z.number().nonnegative().nullable().optional(),
  specialRequirements: z.array(z.string()).optional(),
  notes: z.string().optional()
});

export const OrderExtractionPatchSchema = z.object({
  orderInfoPatch: OrderInfoPatchSchema.optional(),
  itemOperations: z.array(ItemOperationSchema).default([]),
  ambiguities: z.array(z.string()).default([]),
  missingInfo: z.array(z.string()).default([]),
  conflicts: z
    .array(
      z.object({
        field: z.string(),
        description: z.string(),
        options: z.array(z.string()).min(1)
      })
    )
    .default([]),
  unconfirmedSuggestions: z.array(z.string()).default([]),
  assistantReply: z.string().min(1),
  didacticPhase: z.string().optional(),
  suggestedNextQuestion: z.string().optional()
});

export type ItemOperation = z.infer<typeof ItemOperationSchema>;
export type OrderInfoPatch = z.infer<typeof OrderInfoPatchSchema>;
export type OrderExtractionPatch = z.infer<typeof OrderExtractionPatchSchema>;
