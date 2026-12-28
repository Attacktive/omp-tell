interface Peer {
	pid: number;
	sessionId: string | null;
	title: string | null;
}

function recipient(args: string, peers: Peer[]) {
	const match = /^@("(?:[^"\\]|\\.)+"|[^"\s]+)\s+(\S[\s\S]*)$/.exec(args);
	if (!match) {
		throw new Error('Usage: /send @name message or /send @"session name" message');
	}

	const [, token, message] = match;
	let name = token!;
	if (name.startsWith('"')) {
		name = JSON.parse(name);
	}

	const matches = peers.filter(peer => peer.title === name);
	if (!matches.length) {
		throw new Error(`No live session named ${token}. Check /rename and cross-instance messaging.`);
	}

	if (matches.length > 1) {
		throw new Error(`Ambiguous session ${token}. Use /rename to give it a unique name.`);
	}

	return { peer: matches[0]!, message: message! };
}

function completions(prefix: string, peers: Peer[]) {
	if (!/^(?:@(?:"(?:[^"\\]|\\.)*|[^"\s]*))?$/.test(prefix)) {
		return [];
	}

	const quoted = prefix.startsWith('@"');
	const query = prefix.slice(1).toLowerCase();
	const items = [];
	for (const { title } of peers) {
		if (!title) {
			continue;
		}

		let value = title;
		if (quoted || /["\s\\]/.test(title)) {
			value = JSON.stringify(title);
		}

		let candidate = title;
		if (quoted) {
			candidate = value;
		}

		if (candidate.toLowerCase().startsWith(query)) {
			items.push({ value: `@${value}`, label: title });
		}
	}

	return items;
}

export { completions, recipient };
export type { Peer };
