// Let TypeScript accept CSS imports (Metro handles them on web).
declare module '*.css';
declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}
