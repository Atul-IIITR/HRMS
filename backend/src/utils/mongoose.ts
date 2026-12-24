/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ToObjectOptions } from 'mongoose';

/**
 * Shared toJSON options: expose `id`, drop `_id`/`__v`, and optionally strip
 * sensitive fields (e.g. passwordHash). Centralized so every model serializes the
 * same way and we don't repeat the transform in each schema.
 */
export function toJSONOptions(...stripFields: string[]): ToObjectOptions {
  return {
    virtuals: true,
    versionKey: false,
    transform(_doc: any, ret: any) {
      ret.id = ret._id;
      delete ret._id;
      for (const field of stripFields) delete ret[field];
      return ret;
    },
  };
}
