import type { ExtensionAPI } from '@oh-my-pi/pi-coding-agent';
import { AgentProtocolHandler, parseInternalUrl } from '@oh-my-pi/pi-coding-agent/internal-urls';
import { AgentRegistry, MAIN_AGENT_ID } from '@oh-my-pi/pi-coding-agent/registry/agent-registry';
import { isAgentViewSession } from '@oh-my-pi/pi-coding-agent/session/agent-session-handle';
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
	pi.registerCommand('tell', {
		description: 'Send a message to another live session: /tell @name message',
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
			try {
				const session = mainSession();
				const result = await protocol.resolve(roster, { settings: session.settings });
				const { pid, message } = recipient(args, peers(result.content));
				const write = session.getToolByName('write');
				if (!write) {
					throw new Error('The OMP write tool is unavailable.');
				}

				const receipt = await write.execute(crypto.randomUUID(), { path: `agent://${pid}`, content: message });
				const text = receipt.content.find(item => item.type === 'text');
				if (receipt.isError || !text) {
					ctx.ui.notify(text?.text ?? 'No delivery receipt from OMP.', 'error');

					return;
				}

				ctx.ui.notify(text.text, 'info');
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
