// Versión del juego, puesta al compilar (build.mjs) desde package.json. En las pruebas, "dev".
declare const __APP_VERSION__: string | undefined;
export const APP_VERSION: string = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
/** «0.58.0» → «v0.58». */
export const shortVersion = (v: string) => (/^\d+\.\d+/.test(v) ? `v${v.split(".").slice(0, 2).join(".")}` : v);
