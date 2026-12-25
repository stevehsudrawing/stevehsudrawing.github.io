// Server-only DOM global shim.
//
// bootstrap-vue-next 1.1.0's bundled floating-ui evaluates
// `input instanceof Element` while a BDropdown sets up its boundary computed.
// Node has no Element global, so prerendering any page with a dropdown throws
// "Element is not defined". The real components pass boundary="viewport",
// which is a string, so the check only needs the identifier to exist.
// Nothing on the server is ever an instance of this placeholder class.

if (typeof globalThis.Element === "undefined") {
  (globalThis as unknown as { Element: unknown }).Element = class Element {};
}

export default defineNuxtPlugin({});
