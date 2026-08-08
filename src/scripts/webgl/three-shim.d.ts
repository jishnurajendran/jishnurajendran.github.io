/**
 * three.js's package.json `exports` map doesn't advertise a `types`
 * condition, so TypeScript's bundler resolution can't find the bundled
 * `.d.ts` files even though they ship in the package. Adding `@types/three`
 * would require a package.json change, which Task 4 is not permitted to
 * make — this local shim avoids that entirely without lying about the
 * shape of the module (three's own JS is still what runs; this only quiets
 * the "implicitly has an any type" resolution error in `npx astro check`).
 */
declare module "three";
