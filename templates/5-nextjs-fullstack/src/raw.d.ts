// import text from "./file.ts?raw": the rule for it is in next.config.ts.
declare module "*?raw" {
  const text: string;
  export default text;
}
