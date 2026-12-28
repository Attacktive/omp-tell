# omp-tell

Send a message to another running [OMP](https://github.com/can1357/oh-my-pi) session on the same machine, without starting a model turn in the sender.

## Try it locally

On Linux or macOS, start both sessions under the same OS account with `omp --extension ./src/tell.ts`. Enable **Cross-Instance Agent Messaging** in both sessions.

In the recipient, run `/rename API Server`. In the sender, type `/send @` and press Tab to complete a session name:

```text
/send @"API Server" Check the pagination tests and report back.
/send @backend Review the API changes.
```

Names must match exactly and be unique across running projects. If two sessions share a name, rename one before sending.

`/send` submits the text as your own prompt in the receiving session. An idle recipient starts a turn; a busy one receives steering input. This can consume quota. The sender reports handoff, not model acceptance or completion. Check the recipient before retrying an unconfirmed delivery.

**Trust boundary:** Other processes running under your OS account can also submit prompts to named interactive sessions through the local socket. Only enable this extension where you trust those processes. Ordinary agent messages stay separate; there is no IRC fallback.

## Compatibility

The plugin uses internal OMP APIs for the live peer list and messaging setting. Changes to those APIs can break the plugin.

## Development

```sh
bun install
bun run typecheck
bun run lint
bun test
```
