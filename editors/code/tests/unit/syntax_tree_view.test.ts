import * as assert from "node:assert/strict";
import type * as lc from "vscode-languageclient/node";

import { Ctx, type Disposable } from "../../src/ctx";
import type { SyntaxTreeProvider } from "../../src/syntax_tree_provider";
import type { Context } from ".";

type FakeCtx = {
    _client: lc.LanguageClient | undefined;
    prepareSyntaxTreeView(): void;
    disposeClient(): Promise<void>;
    syntaxTreeProvider: SyntaxTreeProvider | undefined;
    syntaxTreeView: unknown;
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
    await ctx.suite("Syntax tree view", (suite) => {
        suite.addTest("is created once and kept across server restarts", async () => {
            const extCleanup: Disposable[] = [];
            const clientCleanup: Disposable[] = [];
            const fakeCtx = createFakeCtx(extCleanup, clientCleanup);
            let disposed = 0;
            try {
                fakeCtx.prepareSyntaxTreeView();
                const view = fakeCtx.syntaxTreeView;
                const provider = fakeCtx.syntaxTreeProvider;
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
                fakeCtx.prepareSyntaxTreeView();

                assert.equal(extCleanup.length, count);
                assert.equal(disposed, 0);

                // The tree view and its four listeners, registered once and owned by the extension.
                assert.equal(extCleanup.length, 5);
                assert.equal(clientCleanup.length, 0);
                assert.equal(fakeCtx.syntaxTreeView, view);
                assert.equal(fakeCtx.syntaxTreeProvider, provider);
            } finally {
                extCleanup.forEach((d) => d.dispose());
            }
        });

        suite.addTest("keeps its tree while the server is stopped", async () => {
            const extCleanup: Disposable[] = [];
            const fakeCtx = createFakeCtx(extCleanup, []);
            try {
                fakeCtx.prepareSyntaxTreeView();
                const provider = fakeCtx.syntaxTreeProvider!;
                const root = { type: "Node", kind: "SOURCE_FILE", children: [] };
                provider.root = root as unknown as typeof provider.root;

                // The provider does not hold a client of its own.
                assert.equal(provider.ctx, fakeCtx);
                await provider.refresh();
                assert.equal(provider.root, root);
            } finally {
                extCleanup.forEach((d) => d.dispose());
            }
        });
    });
}
