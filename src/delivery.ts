import { once } from 'node:events';
import { lstatSync, mkdirSync, unlinkSync } from 'node:fs';
import { createConnection } from 'node:net';
import type { Peer } from './recipient.ts';

const platformError = '/send requires Unix domain sockets and a Unix user account.';

function socketPath(pid: number) {
	if (!process.getuid) {
		throw new Error(platformError);
	}

	const uid = process.getuid();
	const directory = `/tmp/omp-tell-${uid}`;
	mkdirSync(directory, { recursive: true, mode: 0o700 });
	const stats = lstatSync(directory);
	if (!stats.isDirectory() || stats.uid !== uid || (stats.mode & 0o077) !== 0) {
		throw new Error(`Unsafe socket directory: ${directory}`);
	}

	return `${directory}/${pid}.sock`;
}

function parsePrompt(input: unknown) {
	if (!input || typeof input !== 'object' || !('message' in input) || typeof input.message !== 'string' || !input.message.trim()) {
		return;
	}

	if ('sessionId' in input && 'title' in input) {
		return { sessionId: input.sessionId, title: input.title, message: input.message };
	}
}

async function connectionRefused(path: string) {
	const socket = createConnection(path);
	try {
		await once(socket, 'connect');

		return false;
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'ECONNREFUSED') {
			return true;
		}

		throw error;
	} finally {
		socket.destroy();
	}
}

async function removeStaleSocket(path: string) {
	const original = lstatSync(path, { throwIfNoEntry: false });
	if (!original?.isSocket() || !await connectionRefused(path)) {
		return;
	}

	const current = lstatSync(path, { throwIfNoEntry: false });
	if (current?.isSocket() && current.dev === original.dev && current.ino === original.ino) {
		unlinkSync(path);
	}
}

async function listen(current: () => Peer | undefined, submit: (message: string) => void) {
	const unix = socketPath(process.pid);
	await removeStaleSocket(unix);
	const server = Bun.serve({
		unix,
		maxRequestBodySize: 1024 * 1024,
		async fetch(request) {
			if (request.method !== 'POST') {
				return new Response('Expected POST.', { status: 405 });
			}

			const input = parsePrompt(await request.json().catch(() => null));
			if (!input) {
				return new Response('Expected a nonempty prompt.', { status: 400 });
			}

			const peer = current();
			if (!peer) {
				return new Response('Recipient needs a selected model and cross-instance messaging enabled.', { status: 409 });
			}

			if (!peer.sessionId || !peer.title || peer.sessionId !== input.sessionId || peer.title !== input.title) {
				return new Response('Recipient changed. Check the session name.', { status: 409 });
			}

			submit(input.message);

			return new Response(null, { status: 202 });
		}
	});

	server.unref();

	return server;
}

async function send(peer: Peer, message: string) {
	const unix = socketPath(peer.pid);
	const response = await fetch('http://localhost/', {
		unix,
		method: 'POST',
		body: JSON.stringify({ sessionId: peer.sessionId, title: peer.title, message }),
		redirect: 'error',
		signal: AbortSignal.timeout(5000)
	}).catch(error => {
		throw new Error('Delivery unconfirmed. Check that the recipient is running omp-tell before retrying.', { cause: error });
	});

	if (response.status !== 202) {
		throw new Error(await response.text() || `Recipient rejected prompt (${response.status}).`);
	}
}

export { listen, platformError, send, socketPath };
