// The sources import each other as `./x.js`, which is what Vercel's compiled
// output needs. Bun (the runtime here, locally and on Vercel) resolves those to
// the `.ts` by itself. Run directly through Node's type stripping (Node 22.18 or
// later) there is no compiled output, so under Node this points them at the `.ts`.
// Loaded by dev-server.mjs, or with `node --import` to run the tests on Node.
import { existsSync } from 'node:fs';
import * as nodeModule from 'node:module';

if (!process.versions.bun) {
  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        specifier.startsWith('.') &&
        specifier.endsWith('.js') &&
        context.parentURL?.startsWith('file:')
      ) {
        const ts = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL);
        if (!existsSync(new URL(specifier, context.parentURL)) && existsSync(ts)) {
          return nextResolve(ts.href, context);
        }
      }
      return nextResolve(specifier, context);
    },
  });
}
