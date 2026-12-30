import { renderConversationArtifactBody } from "../notes/renderConversation";
import { buildPocketFrontmatter } from "../notes/renderShared";
import type { NormalizedPocketRecording, PocketSyncSettings, PocketTrackedRecord } from "../types";

const MAX_EXTRA_CHECKS = 5;

// The caller supplies only in-window, filtered conversations that would otherwise be skipped.
export function selectRechecks(records: PocketTrackedRecord[], hours: number, now: number): Set<string> {
	if (!hours) {
		return new Set();
	}

	const cutoff = now - hours * 3600000;
	const due = records.map(record => ({
		id: record.id,
		at: Date.parse(record.lastDetailCheckAt ?? "") || 0,
	})).filter(record => record.at <= cutoff);
	due.sort((a, b) => a.at - b.at);
	return new Set(due.slice(0, MAX_EXTRA_CHECKS).map(record => record.id));
}

// Fingerprint the values that affect exported notes. Never cache raw dialogue,
// the API response or the settings object. Exclude the per-run synced_at clock.
export async function conversationDigest(recording: NormalizedPocketRecording, settings: PocketSyncSettings): Promise<string | undefined> {
	// Older webviews can still sync, but cannot skip writes based on a digest.
	if (!globalThis.crypto?.subtle) {
		return undefined;
	}

	const content = JSON.stringify([
		buildPocketFrontmatter([recording], settings, ""),
		renderConversationArtifactBody(recording, settings, "transcript"),
		renderConversationArtifactBody(recording, settings, "summary"),
		renderConversationArtifactBody(recording, settings, "action-items"),
		renderConversationArtifactBody(recording, settings, "mindmap"),
	]);
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
	return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
