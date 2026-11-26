import { Redis } from '@upstash/redis';

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

if (!url || !token) {
  throw new Error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set.');
}

/**
 * The SDK serialises JSON objects on SET and deserialises them on GET.
 * The Lua compare-and-set script always sees the raw JSON string.
 */
export const redis = new Redis({
  url,
  token,
  automaticDeserialization: true,
});
