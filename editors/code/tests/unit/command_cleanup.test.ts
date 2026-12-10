import * as assert from "node:assert/strict";

import * as commands from "../../src/commands";
import type { CtxInit, Disposable } from "../../src/ctx";
import type { Context } from ".";

export async function getTests(ctx: Context) {
    await ctx.suite("Command cleanup", (suite) => {
        suite.addTest("content providers are removed with the commands", async () => {
            const extCleanup: Disposable[] = [];
            const commandCleanup: Disposable[] = [];
            const fakeCtx = {
                subscriptions: extCleanup,
                pushExtCleanup(d: Disposable) {
                    extCleanup.push(d);
                },
                pushCommandCleanup(d: Disposable) {
                    commandCleanup.push(d);
                },
            } as unknown as CtxInit;

            // Ctx creates the commands again on every server start.
            for (const factory of [
                commands.analyzerStatus,
                commands.viewHir,
                commands.viewMir,
                commands.interpretFunction,
                commands.viewFileText,
                commands.viewItemTree,
                commands.expandMacro,
            ]) {
                factory(fakeCtx);
            }

            assert.equal(extCleanup.length, 0);
            // 7 content providers and 2 listeners for each of the 5 live-updating ones.
            assert.equal(commandCleanup.length, 17);
            commandCleanup.forEach((d) => d.dispose());
        });
    });
}
