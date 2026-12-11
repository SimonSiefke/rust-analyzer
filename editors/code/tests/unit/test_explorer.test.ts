import * as assert from "node:assert/strict";
import * as vscode from "vscode";
import type * as lc from "vscode-languageclient/node";

import { Ctx, type Disposable } from "../../src/ctx";
import * as ra from "../../src/lsp_ext";
import { createTestExplorerState, prepareTestExplorer } from "../../src/test_explorer";
import type { Context } from ".";

type NotificationHandler = (params: unknown) => void;

/** A client that records its notification handlers, so that the test can call them. */
function createFakeClient() {
    const handlers = new Map<string, NotificationHandler>();
    const client = {
        onNotification(type: { method: string }, handler: NotificationHandler) {
            handlers.set(type.method, handler);
            return { dispose: () => handlers.delete(type.method) };
        },
    } as unknown as lc.LanguageClient;
    return { client, handlers };
}

/** A `Ctx` with only the client cleanup, so that the real `disposeClient` can run. */
function createCtx(): { ctx: Ctx; disposeClient(): Promise<void> } {
    const ctx = Object.create(Ctx.prototype) as Ctx;
    (ctx as unknown as { clientSubscriptions: Disposable[] }).clientSubscriptions = [];
    const disposeClient = (ctx as unknown as { disposeClient(): Promise<void> }).disposeClient;
    return { ctx, disposeClient: () => disposeClient.call(ctx) };
}

export async function getTests(ctx: Context) {
    await ctx.suite("Test explorer", (suite) => {
        suite.addTest("removes run profiles with the client", async () => {
            const profiles: { label: string; disposed: boolean }[] = [];
            const testController = {
                createRunProfile(label: string) {
                    const profile = { label, disposed: false };
                    profiles.push(profile);
                    return {
                        dispose() {
                            profile.disposed = true;
                        },
                    };
                },
            } as unknown as vscode.TestController;
            const state = createTestExplorerState();
            const { ctx: raCtx, disposeClient } = createCtx();

            // Start, restart and stop the server, like Ctx does.
            prepareTestExplorer(raCtx, testController, state, createFakeClient().client);
            await disposeClient();
            prepareTestExplorer(raCtx, testController, state, createFakeClient().client);
            assert.deepEqual(
                profiles.filter((p) => !p.disposed),
                profiles.slice(2),
            );
            assert.deepEqual(
                profiles.slice(2).map((p) => p.label),
                ["Run Tests", "Debug Tests"],
            );
            await disposeClient();
            assert.deepEqual(
                profiles.filter((p) => !p.disposed),
                [],
            );
        });

        suite.addTest("keeps the discovered tests across server restarts", async () => {
            const testController = vscode.tests.createTestController(
                "rustAnalyzerTestExplorerTest",
                "Rust Analyzer test explorer test",
            );
            const state = createTestExplorerState();
            const { ctx: raCtx, disposeClient } = createCtx();
            const file = { uri: "file:///project/src/lib.rs" };
            const runnable = { label: "test t1" } as unknown as ra.Runnable;
            // The server reports the crate first, then the tests of the file.
            const discovered: ra.DiscoverTestResults = {
                tests: [
                    { id: "crate", label: "crate", kind: "package", canResolveChildren: true },
                    {
                        id: "crate::t1",
                        label: "t1",
                        kind: "test",
                        canResolveChildren: false,
                        parent: "crate",
                        textDocument: file,
                        runnable,
                    },
                ],
                scope: undefined,
                scopeFile: [file],
            };

            try {
                const first = createFakeClient();
                prepareTestExplorer(raCtx, testController, state, first.client);
                first.handlers.get(ra.discoveredTests.method)!(discovered);
                await disposeClient();

                // The test items stay in the controller, so the new client must still find them.
                const second = createFakeClient();
                prepareTestExplorer(raCtx, testController, state, second.client);
                second.handlers.get(ra.discoveredTests.method)!(discovered);

                assert.equal(
                    state.idToTestMap.get("crate::t1"),
                    testController.items.get("crate")!.children.get("crate::t1"),
                );
                // The Debug profile looks up the runnable here.
                assert.equal(state.idToRunnableMap.get("crate::t1"), runnable);
            } finally {
                await disposeClient();
                testController.dispose();
            }
        });
    });
}
