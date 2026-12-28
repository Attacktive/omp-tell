import type { ExtensionAPI } from '@oh-my-pi/pi-coding-agent';
import { AgentProtocolHandler, parseInternalUrl } from '@oh-my-pi/pi-coding-agent/internal-urls';
import { AgentRegistry, MAIN_AGENT_ID } from '@oh-my-pi/pi-coding-agent/registry/agent-registry';
import { isAgentViewSession } from '@oh-my-pi/pi-coding-agent/session/agent-session-handle';
import { cfgTaskCrossInstance } from '@oh-my-pi/pi-coding-agent/task/settings';
import { listen, platformError, send } from './delivery.ts';
import type { Peer } from './recipient.ts';
import { completions, recipient } from './recipient.ts';

const protocol = new AgentProtocolHandler();
const roster = parseInternalUrl('agent://peers?all&json');

function mainSession() {
	const session = AgentRegistry.global().get(MAIN_AGENT_ID)?.session;
	if (!session || !isAgentViewSession(session)) {
		throw new Error('No active OMP main session.');
	}

	return session;
}

function peers(content: string) {
	const entries: Peer[] = JSON.parse(content);
	if (!Array.isArray(entries) || entries.some(peer => !Number.isSafeInteger(peer.pid) || peer.pid <= 0)) {
		throw new Error('Unexpected OMP peer roster. Check your OMP version.');
	}

	return entries;
}

export default function tell(pi: ExtensionAPI) {
	let server: Bun.Server<undefined> | undefined;
	pi.on('session_start', async (_event, ctx) => {
		if (ctx.agent.kind !== 'main' || !ctx.hasUI || !process.getuid || server) {
			return;
		}

		server = await listen(
			() => {
				if (!ctx.model || !cfgTaskCrossInstance.get(mainSession().settings)) {
					return;
				}

				return { pid: process.pid, sessionId: ctx.sessionManager.getSessionId(), title: pi.getSessionName() ?? null };
			},
			message => {
				void pi.sendUserMessage(message, { attribution: 'user' }).catch(error => {
					ctx.ui.notify(`Could not submit /send prompt: ${error}`, 'error');
				});
			}
		);
	});

	pi.on('session_shutdown', async () => {
		await server?.stop(true);
		server = undefined;
	});

	pi.registerCommand('send', {
		description: 'Send a message to another live session: /send @name message',
		getArgumentCompletions(prefix) {
			try {
				// The command API is synchronous; the native roster resolves from memory.
				const result = Bun.peek(protocol.resolve(roster, { settings: mainSession().settings }));
				if (result instanceof Promise) {
					void result.catch(() => undefined);

					return null;
				}

				return completions(prefix, peers(result.content));
			} catch {
				// Report unavailable messaging on submission, not on each keystroke.
				return null;
			}
		},
		async handler(args, ctx) {
			if (!process.getuid) {
				ctx.ui.notify(platformError, 'error');

				return;
			}

			try {
				const session = mainSession();
				const result = await protocol.resolve(roster, { settings: session.settings });
				const { peer, message } = recipient(args, peers(result.content));
				await send(peer, message);
				ctx.ui.notify(`Handed prompt to ${peer.title}.`, 'info');
			} catch (error) {
				if (error instanceof Error) {
					ctx.ui.notify(error.message, 'error');

					return;
				}

				ctx.ui.notify(String(error), 'error');
			}
		}
	});
}
