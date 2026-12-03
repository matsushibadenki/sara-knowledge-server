import { z } from 'zod';

const isoDate = z.iso.date();
const timeWithOffset = /^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;
const utcTime = /^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?Z$/;

export function dateTimeSchema({ offset = false } = {}) {
  const timePattern = offset ? timeWithOffset : utcTime;
  return z.string().refine((value) => (
    isoDate.safeParse(value.slice(0, 10)).success && timePattern.test(value.slice(10))
  ), 'Invalid datetime');
}

export function partialWithoutDefaults(schema) {
  // Zod 4 applies defaults even inside optional fields. PATCH must preserve omitted values.
  const shape = Object.fromEntries(Object.entries(schema.shape).map(([key, field]) => [
    key, field instanceof z.ZodDefault ? field.unwrap() : field,
  ]));
  return schema.extend(shape).partial();
}
