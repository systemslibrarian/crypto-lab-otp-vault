/* Vite resolves shared-runner source imports carrying the `?raw` suffix. */
declare module "*?raw" {
  const contents: string;
  export default contents;
}
