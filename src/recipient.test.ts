import { expect, it } from 'bun:test';
import { completions, recipient } from './recipient.ts';

const peers = [
	{ pid: 101, sessionId: 'a', title: 'backend' },
	{ pid: 102, sessionId: 'b', title: 'API Server' },
	{ pid: 103, sessionId: 'c', title: null }
];

it(
	'preserves the message after a quoted name, including mentions and newlines',
	() => {
		expect(recipient('@"API Server" check @backend\n  then report', peers))
			.toEqual({ peer: peers[1]!, message: 'check @backend\n  then report' });
	}
);

it(
	'rejects a missing message, broken quoting, and partial or duplicate names',
	() => {
		for (const args of ['@backend  ', '@"API Server check', '@back check', 'backend check']) {
			expect(() => recipient(args, peers))
				.toThrow();
		}

		expect(() => recipient('@backend check', [...peers, { pid: 104, sessionId: 'd', title: 'backend' }]))
			.toThrow(/ambiguous/i);
	}
);

it(
	'completes names with spaces or quotes and stops completing inside the message',
	() => {
		const targets = [...peers, { pid: 104, sessionId: 'd', title: 'a "test"' }];
		expect(completions('@', targets).map(({ value }) => recipient(`${value} check`, targets).peer.pid))
			.toEqual([101, 102, 104]);

		expect(completions('@"api s', targets).map(item => item.value))
			.toEqual(['@"API Server"']);
		expect(completions('@"a \\"t', targets).map(item => item.label))
			.toEqual(['a "test"']);
		expect(completions('@backend check', targets))
			.toEqual([]);
	}
);
