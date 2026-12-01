import { Redis } from '@upstash/redis';

// Vercel's Upstash integration names these KV_REST_API_*; a direct Upstash
// database uses UPSTASH_REDIS_REST_*. Either pair works.
const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

if (!url || !token) {
  throw new Error(
    'Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN, or KV_REST_API_URL and KV_REST_API_TOKEN.',
  );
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
