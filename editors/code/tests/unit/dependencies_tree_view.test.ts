import * as assert from "node:assert/strict";
import type * as lc from "vscode-languageclient/node";

import { Ctx, type Disposable } from "../../src/ctx";
import type { RustDependenciesProvider } from "../../src/dependencies_provider";
import type { Context } from ".";

type FakeCtx = {
    _client: lc.LanguageClient | undefined;
    prepareTreeDependenciesView(): void;
    disposeClient(): Promise<void>;
    dependenciesProvider: RustDependenciesProvider | undefined;
    dependencyTreeView: unknown;
};

function createFakeCtx(extCleanup: Disposable[], clientCleanup: Disposable[]): FakeCtx {
    return Object.assign(Object.create(Ctx.prototype), {
        _client: undefined,
        pushExtCleanup(d: Disposable) {
            extCleanup.push(d);
        },
        pushClientCleanup(d: Disposable) {
            clientCleanup.push(d);
        },
    }) as FakeCtx;
}

export async function getTests(ctx: Context) {
    await ctx.suite("Dependencies tree view", (suite) => {
        suite.addTest("is created once and kept across server restarts", async () => {
            const extCleanup: Disposable[] = [];
            const clientCleanup: Disposable[] = [];
            const fakeCtx = createFakeCtx(extCleanup, clientCleanup);
            let disposed = 0;
            try {
                fakeCtx.prepareTreeDependenciesView();
                const view = fakeCtx.dependencyTreeView;
                const provider = fakeCtx.dependenciesProvider;
                const count = extCleanup.length;
                for (const d of extCleanup) {
                    const dispose = d.dispose.bind(d);
                    d.dispose = () => {
                        disposed += 1;
                        return dispose();
                    };
                }

                // Stop the server as a restart does, then start it again.
                fakeCtx._client = { dispose: async () => {} } as unknown as lc.LanguageClient;
                await fakeCtx.disposeClient();
                assert.equal(fakeCtx._client, undefined);
                fakeCtx.prepareTreeDependenciesView();

                assert.equal(extCleanup.length, count);
                assert.equal(disposed, 0);

                // The tree view and its two listeners, registered once and owned by the extension.
                assert.equal(extCleanup.length, 3);
                assert.equal(clientCleanup.length, 0);
                assert.equal(fakeCtx.dependencyTreeView, view);
                assert.equal(fakeCtx.dependenciesProvider, provider);
            } finally {
                extCleanup.forEach((d) => d.dispose());
            }
        });

        suite.addTest("reads the current client", async () => {
            const extCleanup: Disposable[] = [];
            const fakeCtx = createFakeCtx(extCleanup, []);
            try {
                fakeCtx.prepareTreeDependenciesView();
                const provider = fakeCtx.dependenciesProvider!;
                const getRootDependencies = () =>
                    (
                        provider as unknown as { getRootDependencies(): Promise<unknown[]> }
                    ).getRootDependencies();

                // The provider does not hold a client of its own.
                assert.equal(provider.ctx, fakeCtx);
                assert.deepEqual(await getRootDependencies(), []);

                fakeCtx._client = {
                    sendRequest: async () => ({
                        crates: [{ name: "serde", version: "1.0.0", path: "file:///serde" }],
                    }),
                } as unknown as lc.LanguageClient;
                const roots = (await getRootDependencies()) as { label: string }[];
                assert.deepEqual(
                    roots.map((dep) => dep.label),
                    ["serde"],
                );
            } finally {
                extCleanup.forEach((d) => d.dispose());
            }
        });
    });
}
