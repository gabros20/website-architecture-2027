# Talking with an agent

27 December 2026. How a person can speak with an agent and hear it, and what that takes. Marks: **tried** here, **read** in code or documentation, **claimed** by a vendor.

## Three steps

| | What a person does | What it takes | State |
| --- | --- | --- | --- |
| 1 | Sends a voice message | Sound becomes words before the usual loop, and an answer can become sound after it | Built for Telegram |
| 2 | Calls from a page | A voice model with a line to the browser, and a second line to us | Built |
| 3 | Calls from a telephone | A number, a provider for SIP, and a check who is calling | Not built. The second line is the same one |

## Three ways to build a call

| | Why | Why not |
| --- | --- | --- |
| Words, model, sound, one after the other | Any model, any voice, everything on your own server | You build the pauses, the interrupting and the noise yourself, or take a framework such as LiveKit or Pipecat with a media server |
| A voice model that is the agent | Shortest way to a demo | Its work ends with the call, and it reasons less well than the agent |
| **A voice model in front of the agent** | Talks at once while the agent takes its time. The agent stays what it is | Two models. The voice must learn to hand over and not to guess |

The third is what OpenAI's newest voice model is made for ("delegation", read), and it fits us: the agent, its budget, its questions and its memory are there already.

## Who offers what

| | Protocol | Price | For us |
| --- | --- | --- | --- |
| OpenAI `gpt-realtime-2.1`, `-mini` | Realtime: WebRTC, a second line, SIP | A million tokens of sound: 32 in, 64 out. Mini: 10 and 20 | Built. The protocol that most others copy |
| OpenAI `gpt-live-1.2` | Its own, with delegation | 5 cents a minute, 2 when nobody talks | The best next one. It bills silence |
| xAI, ElevenLabs, Azure | Like Realtime, each a little different | Look it up | Not tried |
| Gemini Live | Its own | 3 in, 12 out | Would need a file of its own |
| Hugging Face speech-to-speech, LocalAI, Speaches | Like Realtime over WebSocket | Your own computer | We found no second line in what they document, and did not try. The sound would have to pass through us |
| Soniox, words and sound apart | Its own | 12 cents an hour for words, 70 for sound, Hungarian in both | For step 1, or a chain of your own |

Nobody independent has compared how they understand Hungarian. Try it with your own recordings.

## Decisions

- **The voice gets three tools:** `ask_agent`, `stop_agent`, `hang_up`. `ask_agent` answers at once that the agent has it. The result comes later as a message.
- **It begins to speak only when nobody does.** News waits until the caller is silent, the answer before it has ended and its sound has played.
- **The agent gets both:** what the voice understood, and what the caller said, written down by a third model. When they differ, the agent can see it.
- **A yes stays on the screen.** Who calls is known from the key and never from a voice.
- **A call is a row with a lease,** like a task. So a server that dies loses no call, and two servers never both listen.
- **Money for the next answer is put aside before it can begin.** The most it can cost is known, because the voice keeps only 8,000 tokens in mind and says 2,000 at most: 42 cents with the big model, 13 with the small one.
- **Limits are kept on the server.** In many examples only the page ends a call. A page can be closed, and the bill goes on.

## Tried

Ten tests with a made-up provider: talking and working at the same time, news that waits, the bill, no money, two servers, a server that stops, a yes that isn't taken, hanging up from both sides, a line that breaks. One with the built server and `kill -9`. One in a real browser, with a real WebRTC connection between two ends in the same page and a sound that nobody can hear.

**With the real `gpt-realtime-2.1-mini`,** on 27 December 2026. The caller was a sentence that macOS had written into a file, and nobody heard anything. It asked how many years of active development postgresql.org/about mentions. The agent was Claude Sonnet 5.6.

| From the last word of the caller to | Seconds |
| --- | --- |
| The voice says that the agent is on it | 1.1 |
| It tells what the agent found on the page | 7.0 |
| It says goodbye and has hung up | 4.8 |

The answer was right. What the caller said stood in the task word for word, with the address. It handed the question over instead of guessing, also when the caller muted themselves right after it. Three calls with the voice and its writing cost 1.9 cents. A caller that sends no sound at all after a sentence, not even noise, got no answer: the provider didn't notice the end. A microphone never does that, and our mute button didn't either.

**Not tried:** a person, Hungarian, a loud room, and somebody who talks over the voice.

Reading our own code once more as an attacker found five faults, all repaired. A result counted as told before the voice had said it. Nobody asked the voice again when it was already speaking. After a broken line we waited for a sound that had long ended. And in two places a death or a hang-up at the wrong moment left the money for one answer uncounted, or put aside too long.
