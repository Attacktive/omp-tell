# omp-tell

Send a message to another running [OMP](https://github.com/can1357/oh-my-pi) session on the same machine, without starting a model turn in the sender.

## Try it locally

From this checkout, start the sending session with `omp --extension ./src/tell.ts`. The recipient needs only OMP's built-in cross-instance messaging. Enable **Cross-Instance Agent Messaging** in both sessions.

In the recipient, run `/rename API Server`. In the sender, type `/tell @` and press Tab to complete a session name:

```text
/tell @"API Server" Check the pagination tests and report back.
/tell @backend Review the API changes.
```

Names must match exactly and be unique across running projects. If two sessions share a name, rename one before sending.

OMP delivers the text as an IRC message from the sending session, not as a user-authored prompt. An idle recipient can start a model turn and consume quota. A delivery receipt does not mean the work is complete.

## Compatibility

Tested with OMP 19.8.14. The plugin uses internal OMP APIs for the live peer list and the sender's `write` tool. Changes to those APIs can break the plugin.

## Development

```sh
bun install
bun run typecheck
bun run lint
bun test
```
