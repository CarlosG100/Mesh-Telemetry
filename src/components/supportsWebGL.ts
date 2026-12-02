export default function supportsWebGL() {
  if (typeof window === "undefined") return false;
  return typeof window.WebGLRenderingContext !== "undefined" || typeof window.WebGL2RenderingContext !== "undefined";
}
