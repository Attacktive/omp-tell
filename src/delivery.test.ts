import { expect, it } from 'bun:test';
import { listen, send, socketPath } from './delivery.ts';

it.skipIf(Boolean(process.getuid))(
	'reports the platform requirement for both sides of delivery',
	async () => {
		const peer = { pid: process.pid, sessionId: 'test', title: 'receiver' };
		await expect(listen(() => peer, console.log))
			.rejects.toThrow(/requires Unix domain sockets/);
		await expect(send(peer, 'hello'))
			.rejects.toThrow(/requires Unix domain sockets/);
	}
);

it.skipIf(!process.getuid)(
	'reclaims a crashed listener without displacing a live one',
	async () => {
		const peer = { pid: process.pid, sessionId: crypto.randomUUID(), title: 'receiver' };
		const unix = socketPath(peer.pid);
		const child = Bun.spawnSync([process.execPath, '-e', `Bun.serve({ unix: ${JSON.stringify(unix)}, fetch: () => new Response() }); process.kill(process.pid, 'SIGKILL')`]);
		expect(child.signalCode)
			.toBe('SIGKILL');

		const received: string[] = [];
		const server = await listen(() => peer, message => received.push(message));
		try {
			await expect(listen(() => peer, console.log))
				.rejects.toThrow(/EADDRINUSE/);

			await send(peer, 'still here');
			expect(received)
				.toEqual(['still here']);
		} finally {
			await server.stop(true);
		}
	}
);

it.skipIf(!process.getuid)(
	'delivers verbatim user input only to the selected session, including after a rename or switch',
	async () => {
		const peer = { pid: process.pid, sessionId: crypto.randomUUID(), title: 'API Server' };
		const received: string[] = [];
		let current: typeof peer | undefined = peer;
		const server = await listen(() => current, message => received.push(message));
		try {
			const prompt = 'check @backend\n  then report';
			await send(peer, prompt);
			await expect(send({ ...peer, sessionId: 'previous' }, 'wrong session'))
				.rejects.toThrow(/changed/);
			await expect(send({ ...peer, title: 'old name' }, 'wrong name'))
				.rejects.toThrow(/changed/);

			current = undefined;
			await expect(send(peer, 'unavailable'))
				.rejects.toThrow(/selected model/);
			expect(received)
				.toEqual([prompt]);
		} finally {
			await server.stop(true);
		}

		await expect(send(peer, 'offline'))
			.rejects.toThrow(/omp-tell/);
	}
);
