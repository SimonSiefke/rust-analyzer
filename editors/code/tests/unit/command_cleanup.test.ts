import * as assert from "node:assert/strict";
import type * as vscode from "vscode";

import * as commands from "../../src/commands";
import { Ctx, type CommandFactory, type CtxInit, type Disposable } from "../../src/ctx";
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

            try {
                // Ctx creates the commands again on every server start.
                for (const factory of [
                    commands.analyzerStatus,
                    commands.viewHir,
                    commands.viewMir,
                    commands.getFailedObligations,
                    commands.interpretFunction,
                    commands.viewFileText,
                    commands.viewItemTree,
                    commands.expandMacro,
                ]) {
                    factory(fakeCtx);
                }

                assert.equal(extCleanup.length, 0);
                // 8 content providers and 2 listeners for each of the 6 live-updating ones.
                assert.equal(commandCleanup.length, 20);
            } finally {
                [...extCleanup, ...commandCleanup].forEach((d) => d.dispose());
            }
        });

        suite.addTest("Ctx disposes them when the commands are registered again", async () => {
            const subscriptions: Disposable[] = [];
            const disposed: number[] = [];
            let generation = 0;
            // Records which generation of the commands each disposed resource belonged to.
            const probe: CommandFactory = {
                enabled: () => () => {},
                disabled: (ctx) => {
                    const current = ++generation;
                    ctx.pushCommandCleanup({ dispose: () => disposed.push(current) });
                    return () => {};
                },
            };
            const extCtx = {
                subscriptions,
                extension: { packageJSON: {} },
                globalState: { get: () => undefined },
                workspaceState: { get: () => undefined },
            } as unknown as vscode.ExtensionContext;

            try {
                // The constructor registers the first generation of the commands.
                const raCtx = new Ctx(extCtx, { commandCleanupProbe: probe }, { kind: "Empty" });
                assert.deepEqual(disposed, []);

                // As on every server start and stop.
                (
                    raCtx as unknown as { updateCommands(forceDisable?: "disable"): void }
                ).updateCommands("disable");
                assert.deepEqual(disposed, [1]);

                raCtx.dispose();
                assert.deepEqual(disposed, [1, 2]);
            } finally {
                subscriptions.forEach((d) => d.dispose());
            }
        });
    });
}
