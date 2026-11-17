import type * as monacoNs from 'monaco-editor';

/** The monaco-editor module surface — the `monaco` namespace. */
export type MonacoNamespace = typeof monacoNs;

/**
 * The Monaco API the editor uses.
 *
 * PORTING: this is an INTERFACE, not a type alias. A type alias to
 * `typeof import('monaco-editor')` is expanded by the declaration emit
 * (`monacoReady: (monaco: typeof import("monaco-editor"))`), and the
 * declaration rollup then mangles THAT into
 * `import { monacoEditor } from 'monaco-editor'` — a name monaco-editor
 * does not export, so the SHIPPED types referenced a phantom binding
 * (TS2305 with skipLibCheck off, `any` with it on). An interface keeps its
 * name through the emit, so the rollup has nothing to mangle.
 */
export interface Monaco extends MonacoNamespace {}

declare global {
  interface Window {
    monaco?: Monaco;
  }
}

type LoaderConfig = {
  monaco?: Monaco;
};

let monacoInstance: Monaco | null = null;
let initPromise: Promise<Monaco> | null = null;

/**
 * PORTING: upstream re-uses `@monaco-editor/react`'s `loader`; this package does
 * not depend on @monaco-editor/react, so the same singleton surface is
 * re-implemented on top of `monaco-editor` directly:
 *  - `config({ monaco })` registers a self-hosted instance (the README
 *    "Self-hosting Monaco Editor" story: assign `self.monaco` /
 *    `self.MonacoEnvironment` and call `loader.config({ monaco })`).
 *  - `init()` resolves the instance exactly once, preferring a configured
 *    instance, then `window.monaco`, then lazily importing `monaco-editor`.
 *  - `window.MonacoEnvironment` overrides are honoured because monaco-editor
 *    itself consumes them (worker provisioning); nothing is overridden here.
 *
 * WORKER SETUP (consumer's job): upstream gets monaco's web workers for free
 * because @monaco-editor/react provisions them. This port imports the
 * `monaco-editor` package directly, so the CONSUMER's bundler must provide
 * them — a self-hosted monaco without a worker configuration logs
 * "Cannot read properties of undefined (reading 'toUrl')" and the
 * TypeScript language service (the function editor's lint/diagnostics) never
 * starts. With Vite:
 *
 *   import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
 *   import tsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker';
 *   self.MonacoEnvironment = {
 *     getWorker(_, label) {
 *       return label === 'typescript' || label === 'javascript' ? new tsWorker() : new editorWorker();
 *     },
 *   };
 *
 *   (monaco-editor ≥ 0.56 ships an exports map — the older deep
 *   `/esm/vs/...` specifiers double under it and Vite 8 / rolldown reject
 *   them; on ≤ 0.55 the deep paths are the ones that resolve.)
 *
 * (monaco labels the TypeScript language service 'typescript' AND
 * 'javascript' — the function editor's default language is javascript — and
 * upstream's README routes both to the ts worker.)
 */
export const loader = {
  config: (config: LoaderConfig): void => {
    if (config?.monaco) {
      monacoInstance = config.monaco;
      initPromise = Promise.resolve(config.monaco);
    }
  },

  init: (): Promise<Monaco> => {
    if (initPromise) {
      return initPromise;
    }

    if (window.monaco) {
      monacoInstance = window.monaco;
      initPromise = Promise.resolve(monacoInstance);
      return initPromise;
    }

    initPromise = import('monaco-editor').then((monaco) => {
      monacoInstance = monaco;
      return monaco;
    });
    return initPromise;
  },

  __getMonacoInstance: (): Monaco | null => monacoInstance,
};

// PORTING(SSR): `self` doesn't exist under Node SSR — guard the module-level
// pre-config (client-only, SSR-import-safe — see docs/PORTING.md "Stance").
if (typeof self !== 'undefined' && self.monaco) {
  loader.config({ monaco: self.monaco });
}
