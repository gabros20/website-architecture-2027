# Answers from a model

Needs [limits](../limits/README.md) and the credits of [access](../access/README.md). The model is one function that gives text in pieces, so tests need no key and changing the provider touches one line.

- Every question costs you money. Check the person, the limit and the credits before you ask, and give the model a longest answer.
- Wait for the first piece before answering. A provider that is down then gives a real error, and the credit goes back.
- When the visitor leaves, `request.signal` stops the model. Pass it on.
- **What comes back is text of a stranger.** Show it as text. For Markdown use a component that builds elements, never `dangerouslySetInnerHTML`, and allow no pictures from other sites: their address can carry data away. The security policy already refuses them.
- **The model has the rights of the person who asks**, not yours. A tool it can call goes through the same `store.server.ts` with their id. Anything that sends, buys or deletes waits for a click.
- With the AI SDK, `ask` returns the `textStream` of `streamText({ model, prompt, abortSignal, maxOutputTokens })`. Read in its documentation how your version reports an error in the stream, and throw it.
- Longer than a minute? Write the answer into a row from a job ([jobs](../jobs/README.md)), and let the page read the row.

## What is in it

| | |
| --- | --- |
| Brings along | [access](../access/README.md), [limits](../limits/README.md) |
| Pages | none |
| To call from your code | `answerQuestion` |
| Tests | `src/features/ask/http.test.ts` |

## Where it stops

- One question gets one answer. There is no conversation, nothing is saved, and the model has no tools.
- The box for the question and the function that calls the model are yours.
- Each question takes one credit of the kind `answer`, so somebody has to `give` them first.
- When the server stops in the middle, the answer is lost and its credit is used.
- For a chat with saved conversations and costs in dollars start from `6-ai-chat` instead.

## Build on it

- **The address** is a route that calls `answerQuestion(request, { db, userId, ask })`, with the id from the login. Its answer is text that grows.
- **Another provider** is another function of the type `Ask`. Nothing else knows it.
- **Free answers every month** are `give` from [access](../access/README.md) with a source for each month.
- **A longer piece of work** is a job that writes its answer into a row, and the page reads the row.
- **Keep:** limit, credit, then model, in this order. The tests hold it.
