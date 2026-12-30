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
		`,
		resolveDir: process.cwd(),
	},
	plugins: [{
		name: "mock-obsidian",
		setup(builder) {
			builder.onResolve({ filter: /^obsidian$/ }, () => ({ path: "obsidian", namespace: "mock" }));
			builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
				contents: "export class TFile {} export const normalizePath = path => path;",
			}));
		},
	}],
	bundle: true,
	format: "esm",
	write: false,
});
const { upsertPocketNote } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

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
