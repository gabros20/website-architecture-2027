# Who hears what

Everything that a person writes, and every passage of a file that a model reads, goes to the provider of that model. Your privacy notice has to name each of them, and you need a contract with each about the data of your people. This is what they say about keeping it, read on 1 January 2027. **Look again before you go live:** these rules change, and the links lead to the pages that count.

| Provider, and the setting that turns it on | What it gets | How long it keeps it | Does it train on it? | What to do |
| --- | --- | --- | --- | --- |
| Anthropic, `ANTHROPIC_KEY` | Questions, answers, passages, pictures | Claude Sonnet: not by default. **Claude Opus 5.6: 30 days**, and longer what its safety systems flag. [Page](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention) | No, unless you agree to it | For data that nobody may keep, take Opus out of `models.server.ts` |
| OpenAI, `OPENAI_KEY` | The same, what somebody dictates or says in a call, and the whole text of every file when there is no `VOYAGE_KEY` | Up to 30 days, to look for abuse. We send `store: false`, so nothing else stays. [Page](https://developers.openai.com/api/docs/guides/your-data) | No, unless you opt in | Less than 30 days needs their approval |
| OpenRouter, `OPENROUTER_KEY` | The same, and it passes them on to a host | Each host has its own rules. [Page](https://openrouter.ai/blog/insights/zero-data-retention/) | **Hosts that do get nothing:** we send `data_collection: "deny"` | `zdr: true` beside it leaves out every host that keeps anything. Then some models have none left. Leave the logs in your account off |
| Voyage, `VOYAGE_KEY` | The whole text of every file, and every search in them | Until you opt out it may keep it, afterwards nothing. [Page](https://docs.voyageai.com/docs/faq) | **Yes, until you opt out** | Opt out in the dashboard **before the first file**: it counts from then on. It needs a card on the account |
| ElevenLabs, `ELEVENLABS_KEY` | What somebody dictates, and answers that are read aloud | It keeps a log of requests. Only large customers can turn that off. [Page](https://elevenlabs.io/docs/eleven-api/resources/zero-retention-mode) | **Yes, until you opt out** | Turn it off in the account, under "Data use" in "Terms and Privacy". It counts from then on |
| Brave Search, `SEARCH_KEY` | The words that an agent searches for | Up to 90 days. [Page](https://api-dashboard.search.brave.com/documentation/resources/privacy-notice) | Its notice doesn't say that it does | Your own SearXNG with `SEARCH_URL` instead |
| Your own server, `MODEL_URL`, `VOICE_URL`, `SPEECH_URL`, `CALL_URL` | The same | What you set up | No | Nobody else hears it |

Not every template has every setting: `.env.example` is the list. A sandbox keeps the files of its work until it ends, and the page of its provider says for how long after that.

- **What is deleted here isn't deleted there.** Somebody deletes a conversation or an account: our rows are gone at once, and the copies above end by their own clock. Say so in your privacy notice.
- **What a conversation has quoted from a file stays in it** when the file is deleted. The page says so beside the button.
- **Traces** are off until you name a service for them, and then they have numbers and no words.
- **A new provider** gets a line here before it gets a key.
