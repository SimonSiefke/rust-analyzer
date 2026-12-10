import * as assert from "node:assert/strict";
import type * as vscode from "vscode";
import type * as lc from "vscode-languageclient/node";

import type { Ctx, Disposable } from "../../src/ctx";
import { prepareTestExplorer } from "../../src/test_explorer";
import type { Context } from ".";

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
            let clientCleanup: Disposable[] = [];
            const fakeCtx = {
                pushClientCleanup(d: Disposable) {
                    clientCleanup.push(d);
                },
            } as unknown as Ctx;
            const client = {
                onNotification() {
                    return { dispose() {} };
                },
            } as unknown as lc.LanguageClient;
            const disposeClient = () => {
                clientCleanup.forEach((d) => d.dispose());
                clientCleanup = [];
            };

            // Start, restart and stop the server, like Ctx does.
            prepareTestExplorer(fakeCtx, testController, client);
            disposeClient();
            prepareTestExplorer(fakeCtx, testController, client);
            assert.deepEqual(
                profiles.filter((p) => !p.disposed).map((p) => p.label),
                ["Run Tests", "Debug Tests"],
            );
            disposeClient();
            assert.deepEqual(
                profiles.filter((p) => !p.disposed),
                [],
            );
        });
    });
}
