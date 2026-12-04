# Roo ✦

A Gemini-style chat app for local [Ollama](https://ollama.com) models, with image generation through [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp).
Frontend: Vite + React 19. Backend: Node.js + TypeScript (Express 5).

![app_image_preview](app_image_preview.png)

## Quick start

```bash
ollama serve           # if Ollama isn't already running
npm install
npm run dev            # API on :6500, UI on http://localhost:6400
```

- `npm run dev:lan`: also exposes the UI on your local network over **HTTPS**, so you can open it from your phone (`https://<your-ip>:6400`). The certificate is self-signed and generated locally (no internet needed): accept the browser warning once. HTTPS is required for the microphone on anything other than `localhost`.
- `npm run build && npm start`: production build; the API serves the UI on `http://<your-ip>:6500` (and `http://localhost:6500`). It is available to devices on your trusted local network by default.

## Features

- **Ollama status on launch.** Runs `ollama list`, then adds details from `/api/tags`, `/api/show` and `/api/ps`: parameters, quantization, context length, capabilities (thinking / vision / tools) and whether the model is loaded. If Ollama is down, it says so and checks again every few seconds.
- **Conversations as Markdown files** in `data/conversations/`, one `.md` per chat. They're loaded at launch and saved as soon as the first message is sent. You can rename or delete them from the sidebar.
- **Resumable streaming.** Generation runs on the server, independent of the browser. If you switch to another conversation and come back, the client re-subscribes over SSE: the server first sends a snapshot of the text produced so far, then the live deltas. A reload or dropped connection resumes the same way.
- **Think toggle.** It's disabled for models without the `thinking` capability. The reasoning appears in a collapsible box between the prompt and the answer. It opens while the model thinks and folds away once the answer starts.
- **Auto-scroll.** It follows the stream only while you're at the bottom. Scroll up and it stays where you are; a ↓ button brings you back down.
- **Images and audio** for models that support them (e.g. Gemma 4 with `vision` / `audio`):
  - paste (Ctrl+V) or drag and drop images and audio files, or use **+** (on phones: Camera, Photos, Files);
  - record from the microphone with 🎤 (live waveform, discard / keep, or send right away; 5 min max);
  - attachments are processed in the browser: images are re-encoded to JPEG/PNG with phone-photo rotation applied and scaled to ≤ 2048 px; audio of any format the browser can decode (WebM/Opus, M4A, MP3, OGG…) is converted to 16 kHz mono WAV, which Ollama accepts;
  - files are stored once (content-addressed) in `data/conversations/attachments/` and linked from the conversation's Markdown. Unused files are cleaned up after a conversation is deleted.
- **Image generation** with stable-diffusion.cpp's `sd-cli` (see [Images](#images) below).
- **Stop button**, tokens/s stats, copy buttons, and dark/light themes from the OS setting. Works on desktop and phone.

### Images

The composer has a **Chat / Image** switch. You can change it on any message, so one conversation can mix answers and images. Image prompts are not sent to the chat model.

- **Models:** the topbar picker lists the diffusion models found in the models folder. The settings pill in the composer sets the size (8 presets, from 512² to 21:9), steps, guidance, seed (random by default), text encoder and VAE. Files are scanned recursively and sorted by guessing from their folder or name (`vae`/`ae` → VAE, `qwen`/`t5`/`clip`/… → text encoder, everything else → diffusion). Every picker still lists every file, in case a guess is wrong. The defaults are `z_image_turbo-Q3_K.gguf`, `Qwen3-4B-Instruct-2507-Q4_K_M.gguf` and `ae.safetensors` when they exist.
- **Queue and progress:** there is one GPU, so one job runs at a time across all conversations. Others wait and show how many images are ahead of them. Progress comes from sd-cli's own output: loading, step *n* of *N* with time remaining, then decoding. Like text replies, a generation runs on the server, so you can leave the conversation and come back. **Stop** kills sd-cli, or removes the job from the queue if it hasn't started.
- **Library:** images are saved in `data/images/` as `<id>.png` plus `<id>.json`, which holds the prompt, every parameter, the seed actually used and the duration. The sidebar shows recent images and links to the **Library** page: images grouped by day, with search. Each image opens a viewer with its prompt and parameters and these actions: *Reuse settings* (same prompt, settings and seed), *Download*, *Open chat* and *Delete*. Deleting a conversation keeps its images.

### Markdown (no libraries, no API calls)

The renderer is in `client/src/markdown/`:

- Headings h1–h6 (ATX and setext), **bold**, _italic_, ~~strike~~, `inline code`, links, autolinks, images
- Ordered, bullet and task lists with nesting (lenient about the indentation models actually produce)
- Block quotes, GitHub alerts (`> [!TIP]`), horizontal rules, tables with column alignment
- Fenced code blocks with a copy button and **syntax highlighting** for about 30 languages (JS/TS, Python, C/C++, C#, Java, Go, Rust, PHP, Ruby, Swift, Kotlin, Lua, SQL, Bash, PowerShell, JSON, YAML, TOML/INI, HTML/XML, CSS/SCSS, Diff, Dockerfile, R…)
- **LaTeX** (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`, fenced ` ```math `), converted to native MathML: fractions, roots, sums and integrals, accents, `\mathbb`/`\mathcal`/…, matrices, `cases`, `aligned`, etc. Prices like "$5 and $10" are left as text.
- A small whitelist of inline HTML (`<br>`, `<sub>`, `<sup>`, `<kbd>`, `<mark>`, …), entities and footnote markers. Everything else is escaped. `javascript:` and similar URLs are blocked.

While streaming, only the block being written re-renders, and unfinished constructs (an open code fence, half a table) degrade gracefully.

## Configuration

Set variables in the shell or in a `.env` file at the repo root (git-ignored; start from `.env.example`). Shell values win.

| Variable            | Default                  | Purpose                          |
| ------------------- | ------------------------ | -------------------------------- |
| `ROO_PASSWORD`      | (none)                   | Password to use the app and API (empty = no protection) |
| `ROO_SESSION_DAYS`  | `30`                     | How long a sign-in lasts |
| `OLLAMA_HOST`       | `http://127.0.0.1:11434` | Ollama server                    |
| `PORT`              | `6500`                   | API port                         |
| `HOST`              | `0.0.0.0`                | API bind address (all interfaces) |
| `CONVERSATIONS_DIR` | `./data/conversations`   | Where the `.md` files are stored |
| `IMAGES_DIR`        | `./data/images`          | Generated images and their metadata |
| `SD_DIR`            | `../stablediffusion.cpp` | stable-diffusion.cpp checkout (relative to this repo) |
| `SD_CLI`            | `$SD_DIR/build/bin/sd-cli` | The `sd-cli` executable |
| `SD_MODELS_DIR`     | `$SD_DIR/models`         | Where model files are looked for |
| `SD_BACKEND`        | `te=cpu,vae=cpu,diffusion=vulkan0` | `--backend` (empty to omit) |
| `SD_THREADS`        | `6`                      | `--threads` (empty to omit) |
| `SD_OFFLOAD_TO_CPU` | `1`                      | `--offload-to-cpu` (`0` to omit) |
| `SD_FLASH_ATTN`     | `off,diffusion=on`       | `--flash-attn` (empty to omit) |
| `SD_EXTRA_ARGS`     | (none)                   | Extra arguments for every `sd-cli` run |

### Password protection

With `ROO_PASSWORD` set, every `/api` route (chats, streams, attachments, images) answers `401` until you sign in. Signing in exchanges the password for a signed session token in an `HttpOnly`, `SameSite=Strict` cookie: the password is never stored in the browser, and scripts can't read the token. Changing the password signs everyone out. After 5 wrong attempts from one address, sign-in is locked for 30 s, doubling each time.

## Layout

```
server/src/
  index.ts        REST + SSE routes, static hosting of the built client
  ollama.ts       `ollama list` + API enrichment, streaming /api/chat
  generation.ts   server-side generations with snapshot + live fan-out
  store.ts        Markdown (de)serialization of conversations
  attachments.ts  content-addressed image/audio storage
  diffusion.ts    sd-cli: model scan, queue, progress parsing
  images.ts       generated images (PNG + JSON metadata)
client/src/
  markdown/       parser.ts, highlight.ts, latex.ts, Markdown.tsx
  hooks/          useConversation (SSE subscribe/resume), useStickToBottom, useRecorder
  lib/media.ts    image/audio normalization (canvas, Web Audio → WAV)
  lib/images.ts   size presets, image settings, formatting
  components/     Sidebar, Welcome (status + models), Composer, Attachments, ThinkingBox, …
                  ImageOptions, ImageMessage, ImageViewer, Library, ImageWelcome, ImageModelPicker
  images.css      styles of the image features
```
