import * as assert from "node:assert/strict";
import type * as lc from "vscode-languageclient/node";

import { Ctx, type Disposable } from "../../src/ctx";
import type { SyntaxTreeProvider } from "../../src/syntax_tree_provider";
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

        suite.addTest("does not keep the previous provider", async () => {
            const clientCleanup: Disposable[] = [];
            const fakeCtx = Object.assign(Object.create(Ctx.prototype), {
                pushClientCleanup(d: Disposable) {
                    clientCleanup.push(d);
                },
            }) as {
                prepareSyntaxTreeView(client: lc.LanguageClient): void;
                syntaxTreeProvider: SyntaxTreeProvider | undefined;
            };
            const secondClient = {} as lc.LanguageClient;

            fakeCtx.prepareSyntaxTreeView({} as lc.LanguageClient);
            const first = fakeCtx.syntaxTreeProvider;
            clientCleanup.splice(0).forEach((d) => d.dispose());
            fakeCtx.prepareSyntaxTreeView(secondClient);
            const second = fakeCtx.syntaxTreeProvider;

            assert.equal(second?.ctx.client, secondClient);
            const secondCtx = second?.ctx as unknown as { _syntaxTreeProvider: unknown };
            assert.notEqual(secondCtx._syntaxTreeProvider, first);
            clientCleanup.forEach((d) => d.dispose());
        });
    });
}
