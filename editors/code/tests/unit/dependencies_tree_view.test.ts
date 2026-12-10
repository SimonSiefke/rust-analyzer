import * as assert from "node:assert/strict";
import type * as lc from "vscode-languageclient/node";

import { Ctx, type Disposable } from "../../src/ctx";
import type { RustDependenciesProvider } from "../../src/dependencies_provider";
import type { Context } from ".";

export async function getTests(ctx: Context) {
    await ctx.suite("Dependencies tree view", (suite) => {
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
            }) as { prepareTreeDependenciesView(client: lc.LanguageClient): void };
            const client = {} as lc.LanguageClient;

            fakeCtx.prepareTreeDependenciesView(client);

            // The tree view and its two listeners capture the client.
            assert.equal(extCleanup.length, 0);
            assert.equal(clientCleanup.length, 3);
            clientCleanup.forEach((d) => d.dispose());
        });

        suite.addTest("does not keep the previous provider", async () => {
            const clientCleanup: Disposable[] = [];
            const fakeCtx = Object.assign(Object.create(Ctx.prototype), {
                pushClientCleanup(d: Disposable) {
                    clientCleanup.push(d);
                },
            }) as {
                prepareTreeDependenciesView(client: lc.LanguageClient): void;
                dependenciesProvider: RustDependenciesProvider | undefined;
            };
            const secondClient = {} as lc.LanguageClient;

            fakeCtx.prepareTreeDependenciesView({} as lc.LanguageClient);
            const first = fakeCtx.dependenciesProvider;
            clientCleanup.splice(0).forEach((d) => d.dispose());
            fakeCtx.prepareTreeDependenciesView(secondClient);
            const second = fakeCtx.dependenciesProvider;

            assert.equal(second?.ctx.client, secondClient);
            const secondCtx = second?.ctx as unknown as { _dependenciesProvider: unknown };
            assert.notEqual(secondCtx._dependenciesProvider, first);
            clientCleanup.forEach((d) => d.dispose());
        });
    });
}
