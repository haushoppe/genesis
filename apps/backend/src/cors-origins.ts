import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

/**
 * The production sites whose browsers may call this API cross-origin. Exact
 * strings: an `Origin` header must match one byte for byte, so a look-alike
 * host (`https://cubes.haushoppe.art.example.com`) or another scheme does not.
 */
export const PRODUCTION_ORIGINS: readonly string[] = [
  'https://ordpool.space',
  'https://cat21.space',
  'https://cubes.haushoppe.art',
];

/**
 * A local dev server on any port: `http://localhost:<port>` or
 * `http://127.0.0.1:<port>`. Anchored on both ends, so a suffix such as
 * `http://localhost:4200.example.com` does not match.
 */
const LOCAL_DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/;

/** Whether a browser on `origin` may read this API's responses. */
export function isAllowedOrigin(origin: string): boolean {
  return PRODUCTION_ORIGINS.includes(origin) || LOCAL_DEV_ORIGIN.test(origin);
}

/**
 * CORS for `app.enableCors()`. A request without an `Origin` header (curl,
 * server to server, a same-origin navigation) is served as before. A browser
 * on an allowed origin gets `Access-Control-Allow-Origin` echoing that origin.
 * Any other origin, the opaque `null` of a sandboxed iframe included, gets no
 * `Access-Control-Allow-Origin` header, so its browser withholds the response
 * from the calling page.
 *
 * No route here serves bytes that a sandboxed document reads through CORS: the
 * token preview is a PNG and the animation page loads its images with plain
 * `<img>`, which needs no CORS. So `null` stays outside the list.
 */
export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    callback(null, isAllowedOrigin(origin));
  },
};
