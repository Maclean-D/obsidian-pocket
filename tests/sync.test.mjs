import { Buffer } from "node:buffer";
import process from "node:process";
import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

// Exercise the actual TypeScript modules without loading Obsidian or touching a vault.
const bundle = await build({
	stdin: {
		contents: `
			export { upsertPocketNote } from "./src/notes/upsertNote";
			export { SyncService } from "./src/sync/syncService";
			export { SyncStateStore } from "./src/sync/stateStore";
			export { PocketApi } from "./src/pocket/api";
			export { DEFAULT_SETTINGS, DEFAULT_SYNC_STATE } from "./src/types";
		`,
		resolveDir: process.cwd(),
	},
	plugins: [{
		name: "mock-obsidian",
		setup(builder) {
			builder.onResolve({ filter: /^obsidian$/ }, () => ({ path: "obsidian", namespace: "mock" }));
			builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
				contents: "export class TFile {} export function requestUrl() { throw Error('unexpected network request'); } export const normalizePath = path => path;",
			}));
		},
	}],
	bundle: true,
	format: "esm",
	write: false,
});
const { upsertPocketNote, SyncService, SyncStateStore, PocketApi, DEFAULT_SETTINGS, DEFAULT_SYNC_STATE } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

function memoryVault() {
	const files = new Map();
	return {
		files,
		getAbstractFileByPath: path => files.has(path) ? { path } : null,
		adapter: {
			stat: path => files.has(path) ? { type: "file" } : null,
			read: path => files.get(path),
			write: (path, text) => files.set(path, text),
			mkdir() {},
		},
		create: (path, text) => files.set(path, text),
	};
}

test("tag changes keep adjacent owner fields, lists and annotations intact", async () => {
	const vault = memoryVault();
	const path = "sample.md";
	const owner = "project: Atlas\nlabels:\n  - keep\nowner: Sam";
	vault.files.set(path, [
		"---", "project: Atlas", "recording_id: 'old'", "pocket_tags:", "  - 'green'",
		"labels:", "  - keep", "synced_at: 'then'", "owner: Sam", "---", "My notes",
	].join("\n"));
	const sync = tags => upsertPocketNote({
		app: { vault }, targetPath: path, previousPath: path, noteManagementMode: "managed-block",
		includeFrontmatter: true, dryRun: false,
		rendered: { body: "Test", frontmatter: { recording_id: "new", pocket_tags: tags } },
	});

	for (const tags of [[], ["blue"], [], ["red", "yellow"]]) {
		await sync(tags);
		const [start, header, body] = vault.files.get(path).split(/^---$/m);
		assert.equal(start, "");
		const expected = [owner, "recording_id: 'new'", "pocket_tags:", ...tags.map(tag => "  - '" + tag + "'")];
		assert.equal(header.trim(), expected.join("\n"));
		assert.ok(body.includes("My notes"));
		assert.equal((await sync(tags)).action, "skipped");
	}
});

test("removing legacy properties preserves adjacent lines and nested names", async () => {
	const vault = memoryVault();
	const path = "legacy.md";
	vault.files.set(path, "---\nfirst: ok\npocketSync:\n  nested: old\nlast: ok\ncustom:\n  state: keep\npocket_tags:\n---\nMemo");
	await upsertPocketNote({
		app: { vault }, targetPath: path, previousPath: path, noteManagementMode: "managed-block",
		includeFrontmatter: false, dryRun: false, rendered: { body: "Text", frontmatter: {} },
	});
	assert.ok(vault.files.get(path).startsWith("---\nfirst: ok\nlast: ok\ncustom:\n  state: keep\n---\n\nMemo"));
});

function fixture(t, count = 1) {
	const vault = memoryVault();
	const settings = {
		...DEFAULT_SETTINGS, apiKey: "fixture", includeFrontmatter: true,
		noteManagementMode: "managed-block", deletedRecordingBehavior: "leave",
	};
	const state = { ...DEFAULT_SYNC_STATE, records: {} };
	const store = new SyncStateStore({ syncState: state, savePluginData() {} });
	const sync = new SyncService({ vault }, () => settings, store);
	const run = (options = {}) => sync.runSync({ scope: "all", reason: "interval", ...options });
	const rows = Array.from({ length: count }, (_, i) => ({
		id: String(i), title: "Sample " + i, recording_at: "2026-01-01", updated_at: "2026-01-02",
		tags: [{ id: "t", name: "green" }],
		summarizations: { s: { processingStatus: "completed", v2: { summary: { markdown: "Draft" } } } },
		transcript: { segments: [{ start: 0, end: 2, speaker: "S0", speakerName: "Cedar", text: "Blue" }] },
	}));
	const calls = [];
	t.mock.method(PocketApi.prototype, "testConnection", async () => ({}));
	t.mock.method(PocketApi.prototype, "listAllRecordings", async () => rows);
	t.mock.method(PocketApi.prototype, "getRecordingDetails", async id => {
		calls.push(id);
		return rows[Number(id)];
	});
	return { run, rows, settings, vault, state, calls };
}

test("fixed timestamp edits update one conversation and preserve annotations", async t => {
	const { run, rows, settings, vault, state, calls } = fixture(t);
	assert.equal((await run()).created, 2);
	const path = state.records[0].notePath;
	vault.files.set(path, vault.files.get(path) + "\nPersonal memo");
	const line = rows[0].transcript.segments[0];
	line.speakerName = "Maple";
	await run();
	assert.deepEqual(calls, ["0"]); // No background checks by default.
	settings.conversationRecheckHours = 1;
	state.records[0].lastDetailCheckAt = "2025-01-01";
	await run();
	assert.match(vault.files.get(path), /Maple: Blue/);
	assert.doesNotMatch(vault.files.get(path), /Cedar/);
	await run();
	assert.equal(calls.length, 2);
	const backfill = () => run({ reason: "backfill", backfillDays: 7 });
	line.text = "Amber";
	await backfill();
	assert.match(vault.files.get(path), /Maple: Amber/);
	assert.doesNotMatch(vault.files.get(path), /Blue/);
	rows[0].tags = [];
	rows[0].title = "Revised";
	rows[0].summarizations.s.v2.summary.markdown = "Final";
	await backfill();
	const content = vault.files.get(path);
	assert.match(content, /Personal memo/);
	assert.match(content, /recording_title: 'Revised'/);
	assert.doesNotMatch(content, /green/);
	assert.match(vault.files.get(state.records[0].artifactPaths[1]), /Final/);
	assert.equal((await backfill()).updated, 0);
	assert.equal(vault.files.get(path), content);
	assert.equal(vault.files.size, 2);
	assert.doesNotMatch(JSON.stringify(state.records), /Amber|Maple/);
});

test("optional checks are bounded, rotate, and support existing records without a digest", async t => {
	const { run, settings, state, calls } = fixture(t, 8);
	await run();
	calls.length = 0;
	for (const record of Object.values(state.records)) {
		delete record.lastDetailCheckAt;
		delete record.conversationDigest;
	}
	settings.conversationRecheckHours = 6;
	await run();
	assert.equal(calls.length, 5);
	await run();
	assert.equal(new Set(calls).size, 8);
	await run();
	assert.equal(calls.length, 8);
});

test("filters, disabled updates, dry runs and failed fetches keep the prior digest", async t => {
	const { run, rows, settings, state, vault, calls } = fixture(t);
	await run();
	const before = structuredClone(state.records);
	const path = before[0].notePath;
	const backfill = { reason: "backfill", backfillDays: 7 };
	rows[0].transcript.segments[0].text = "Changed";
	settings.excludeTags = "green";
	await run(backfill);
	settings.excludeTags = "";
	settings.updateExistingNotes = false;
	await run(backfill);
	assert.equal(calls.length, 1);
	settings.updateExistingNotes = true;
	await run({ ...backfill, dryRun: true });
	assert.equal(state.records[0].conversationDigest, before[0].conversationDigest);
	const row = rows[0];
	rows[0] = { ...row, summarizations: {} };
	await run(backfill);
	assert.match(vault.files.get(path), /Cedar: Blue/);
	assert.equal(state.records[0].conversationDigest, before[0].conversationDigest);
	rows[0] = row;
	await run(backfill);
	assert.match(vault.files.get(path), /Cedar: Changed/);
	vault.files.delete(path);
	await run();
	assert.ok(vault.files.has(path));
});

test("a missing transcript or wrong detail ID cannot replace tracked content on recheck", async t => {
	const { run, rows, state, vault } = fixture(t);
	await run();
	const backfill = { reason: "backfill", backfillDays: 7 };
	const digest = state.records[0].conversationDigest;
	const paths = state.records[0].artifactPaths;
	const detail = structuredClone(rows[0]);
	detail.transcript = null;
	const original = rows[0];
	rows[0] = detail;
	assert.equal((await run(backfill)).updated, 0);
	rows[0] = original;
	t.mock.method(PocketApi.prototype, "getRecordingDetails", async () => ({ ...original, id: "different" }));
	assert.equal((await run(backfill)).updated, 0);
	assert.equal(state.records[0].conversationDigest, digest);
	assert.deepEqual(state.records[0].artifactPaths, paths);
	assert.equal(vault.files.size, 2);
});

test("a failed note write retries the correction without committing its digest", async t => {
	const { run, rows, vault, state } = fixture(t);
	await run();
	const before = state.records[0].conversationDigest;
	rows[0].transcript.segments[0].text = "Pending";
	const backfill = { reason: "backfill", backfillDays: 7 };
	t.mock.method(vault.adapter, "write", () => { throw Error("disk error"); }, { times: 1 });
	assert.equal((await run(backfill)).errors.length, 1);
	assert.equal(state.records[0].conversationDigest, before);
	assert.ok((await run(backfill)).updated > 0);
	assert.notEqual(state.records[0].conversationDigest, before);
});
