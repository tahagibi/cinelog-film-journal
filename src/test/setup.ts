import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

if (process.env["CINELOG_ISOLATED"] === "1") {
  const deny = () => {
    throw new Error("External requests are disabled in the CineLog test environment");
  };
  globalThis.fetch = deny;
  XMLHttpRequest.prototype.send = deny;
  globalThis.WebSocket = class {
    constructor() {
      deny();
    }
  } as unknown as typeof WebSocket;
}
