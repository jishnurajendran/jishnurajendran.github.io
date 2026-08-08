// Minimal ambient types for js-yaml — no @types package installed, and this
// task may not touch package.json. Scoped inside src/components/editorial/
// (owned by Task 6) so it doesn't collide with any other task's files.
declare module "js-yaml" {
  export function load(input: string): unknown;
  const yaml: { load: typeof load };
  export default yaml;
}
