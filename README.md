# Enma

A personal assistant for a small business, a YouTube channel, or both. It shows what needs doing, tracks who you wrote to and who answered, turns the news into video ideas, spots videos that are taking off and writes a weekly review. It suggests and drafts; you decide and send.

## Run it
You need Node.js 20 or newer. Put this folder at `Enma` inside your user folder.

1. Copy `settings.example.json` to `settings.json` and fill in your own details. Leave out `business` or `channel` if you don't have one, and Enma hides that part.
2. Pick the AI:
   - **Claude** (default): install Claude Code and sign in.
   - **A free or other model**: copy `ai.example.json` to `data/ai.json`. With [Ollama](https://ollama.com), run `ollama pull qwen3:8b` and set `OLLAMA_CONTEXT_LENGTH=32768`. A hosted service sees your goals, contacts and email lines, and free tiers may keep them.
3. Run `node serve.mjs` and open http://127.0.0.1:4178.

The browser version has no Gmail, dictation or notifications. Those need the Claude desktop app: publish `app/index.html` as your own private artifact and install it (built for Windows).

With a model other than Claude there is also no web search.

## Your data
Everything stays in `data/`, `tasks/` and `know/`, which are not committed.

- `data/leads.csv`: your contacts, with the columns `brand,email,contact,notes,reply_notes,sent_at,fu1_at,fu2_at,v3_at,replied,approved`
- `know/business.md`, `know/channel.md`: a page each about your goals, read before every answer

## Files
- `enma.mjs`: memory and AI
- `people.mjs`: contacts and replies
- `world.mjs`: news and public view counts
- `app/index.html`: the window
- `serve.mjs`: the browser version

Built with Claude Code.
