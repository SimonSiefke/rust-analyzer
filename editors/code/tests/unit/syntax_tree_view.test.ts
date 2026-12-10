import * as assert from "node:assert/strict";
import type * as lc from "vscode-languageclient/node";

import { Ctx, type Disposable } from "../../src/ctx";
import type { Context } from ".";

export async function getTests(ctx: Context) {
    await ctx.suite("Syntax tree view", (suite) => {
        suite.addTest("is removed with the client", async () => {
            const extCleanup: Disposable[] = [];
            const clientCleanup: Disposable[] = [];
            const fakeCtx = Object.assign(Object.create(Ctx.prototype), {
                pushExtCleanup(d: Disposable) {
                    extCleanup.push(d);
                },
                pushClientCleanup(d: Disposable) {
                    clientCleanup.push(d);
                },
            }) as { prepareSyntaxTreeView(client: lc.LanguageClient): void };
            const client = {} as lc.LanguageClient;

            fakeCtx.prepareSyntaxTreeView(client);

            // The tree view and its four listeners capture the client.
            assert.equal(extCleanup.length, 0);
            assert.equal(clientCleanup.length, 5);
            clientCleanup.forEach((d) => d.dispose());
        });
    });
}
