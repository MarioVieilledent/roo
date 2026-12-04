import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import { api, type SendBody } from './api';
import { Composer, type ComposerHandle } from './components/Composer';
import { ArrowDownIcon, ImageIcon, MenuIcon, MicIcon, PlusIcon } from './components/Icons';
import { ImageModelPicker } from './components/ImageModelPicker';
import { ImageReply, LiveImage } from './components/ImageMessage';
import { ImageViewer } from './components/ImageViewer';
import { ImageWelcome } from './components/ImageWelcome';
import { Library } from './components/Library';
import { AssistantMessage, LiveMessage, UserMessage } from './components/MessageView';
import { ModelPicker } from './components/ModelPicker';
import { Sidebar } from './components/Sidebar';
import { Welcome } from './components/Welcome';
import { forgetConversation, useConversation } from './hooks/useConversation';
import { useRoute } from './hooks/useHashRoute';
import { useStickToBottom } from './hooks/useStickToBottom';
import { DEFAULT_IMAGE_SETTINGS, reconcileSettings, settingsFrom, toParams, type ImageSettings } from './lib/images';
import type { Attachment, ConversationSummary, DiffusionStatus, GeneratedImage, Mode, OllamaStatus } from './types';

function usePersisted<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

const isMobile = () => window.matchMedia('(max-width: 860px)').matches;
const hasFiles = (e: DragEvent) => [...e.dataTransfer.types].includes('Files');

export default function App({ onSignOut }: { onSignOut?: () => void }) {
  const [route, go] = useRoute();
  const library = route.page === 'library';
  const id = route.page === 'chat' ? route.id : null;
  const navigate = useCallback((next: string | null) => go({ page: 'chat', id: next }), [go]);
  const [status, setStatus] = useState<OllamaStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [model, setModel] = usePersisted<string | null>('roo.model', null);
  const [think, setThink] = usePersisted('roo.think', false);
  const [collapsed, setCollapsed] = usePersisted('roo.sidebarCollapsed', false);
  const [mode, setMode] = usePersisted<Mode>('roo.mode', 'chat');
  const [imageSettings, setImageSettings] = usePersisted<ImageSettings>('roo.imageSettings', DEFAULT_IMAGE_SETTINGS);
  const [diffusion, setDiffusion] = useState<DiffusionStatus | null>(null);
  const [diffusionRefreshing, setDiffusionRefreshing] = useState(false);
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const [viewer, setViewer] = useState<{ list: GeneratedImage[]; index: number } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const composer = useRef<ComposerHandle>(null);
  const { scrollRef, contentRef, atBottom, scrollToBottom, scrollToTop } = useStickToBottom();

  const refreshList = useCallback(() => {
    api.conversations().then(setConversations).catch(() => {});
  }, []);

  const refreshImages = useCallback(() => {
    api
      .images()
      .then((list) => {
        setImages(list);
        setImagesLoaded(true);
      })
      .catch(() => {});
  }, []);

  const refreshDiffusion = useCallback(async () => {
    setDiffusionRefreshing(true);
    try {
      const s = await api.imageStatus();
      setDiffusion(s);
      setImageSettings((current) => reconcileSettings({ ...DEFAULT_IMAGE_SETTINGS, ...current }, s));
    } catch {
      setDiffusion((prev) => ({
        available: false,
        cli: prev?.cli ?? 'sd-cli',
        modelsDir: prev?.modelsDir ?? '',
        error: 'Could not reach the Roo API server.',
        models: prev?.models ?? [],
        defaults: prev?.defaults ?? {},
        queue: { active: false, waiting: 0 },
      }));
    } finally {
      setDiffusionRefreshing(false);
    }
  }, [setImageSettings]);

  /** A conversation was created or a reply finished: refresh what lists them. */
  const onConversationChange = useCallback(() => {
    refreshList();
    refreshImages();
  }, [refreshList, refreshImages]);

  const refreshStatus = useCallback(async () => {
    setRefreshing(true);
    try {
      const s = await api.status();
      setStatus(s);
      // Keep the chosen model if it still exists; otherwise prefer a loaded one.
      setModel((current) => {
        if (current && s.models.some((m) => m.name === current)) return current;
        return (s.models.find((m) => m.loaded) ?? s.models[0])?.name ?? current;
      });
    } catch {
      setStatus((prev) => ({
        running: false,
        installed: prev?.installed ?? true,
        host: prev?.host ?? 'localhost:11434',
        command: 'ollama list',
        output: 'Could not reach the Roo API server.',
        source: 'none',
        error: 'API server unreachable',
        models: [],
        checkedAt: new Date().toISOString(),
      }));
    } finally {
      setRefreshing(false);
    }
  }, [setModel]);

  // Launch: run `ollama list` (via the API) and fetch the saved conversations.
  useEffect(() => {
    void refreshStatus();
    refreshList();
    refreshImages();
  }, [refreshStatus, refreshList, refreshImages]);

  // Models may have been added since the last check: look again when switching to Image.
  useEffect(() => {
    if (mode === 'image' || diffusion === null) void refreshDiffusion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Poll Ollama quickly while it's down so the UI flips as soon as it starts.
  useEffect(() => {
    const t = setInterval(() => void refreshStatus(), status?.running ? 30000 : 4000);
    return () => clearInterval(t);
  }, [status?.running, refreshStatus]);

  // Keep the sidebar's "generating" indicators fresh.
  const anyGenerating = conversations.some((c) => c.generating);
  useEffect(() => {
    if (!anyGenerating) return;
    const t = setInterval(refreshList, 2500);
    return () => clearInterval(t);
  }, [anyGenerating, refreshList]);

  // An image may have finished in a conversation that isn't open (e.g. while on the library).
  useEffect(() => {
    if (!anyGenerating) refreshImages();
  }, [anyGenerating, refreshImages]);

  const { conv, live, error, send, stop } = useConversation(id, onConversationChange);

  // Opening a conversation switches to the model it was using (if available),
  // and to Image mode when its last prompt was an image.
  useEffect(() => {
    if (!conv) return;
    if (conv.model && status?.models.some((m) => m.name === conv.model)) setModel(conv.model);
    const lastPrompt = conv.messages.findLast((m) => m.role === 'user');
    if (lastPrompt) setMode(lastPrompt.mode === 'image' ? 'image' : 'chat');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv?.id]);

  useLayoutEffect(() => {
    if (id) scrollToBottom();
    else scrollToTop();
  }, [id, conv?.id, scrollToBottom, scrollToTop]);

  useEffect(() => {
    document.title = library ? 'Library · Roo' : conv?.title ? `${conv.title} · Roo` : 'Roo';
  }, [conv?.title, library]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const select = (next: string | null) => {
    navigate(next);
    setDrawerOpen(false);
  };

  const handleSend = async (content: string, attachments: Attachment[]) => {
    let body: SendBody;
    if (mode === 'image') {
      const image = toParams(imageSettings);
      if (!image) return false;
      body = { content, model: model ?? '', think: false, mode: 'image', image };
    } else {
      if (!model) return false;
      body = { content, model, think: think && thinkSupported !== false, attachments };
    }
    try {
      scrollToBottom();
      const createdId = await send(body);
      if (createdId) navigate(createdId);
      return true;
    } catch (e) {
      setToast(e instanceof Error ? e.message : String(e));
      return false;
    }
  };

  const handleDelete = async (cid: string) => {
    try {
      await api.remove(cid);
      forgetConversation(cid);
      if (cid === id) navigate(null);
      refreshList();
    } catch (e) {
      setToast(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRename = async (cid: string, title: string) => {
    await api.rename(cid, title).catch((e) => setToast(e.message));
    refreshList();
  };

  const openImage = useCallback(
    (image: GeneratedImage) => {
      const index = images.findIndex((i) => i.id === image.id);
      setViewer(index === -1 ? { list: [image], index: 0 } : { list: images, index });
    },
    [images],
  );

  const handleReuse = (image: GeneratedImage) => {
    setImageSettings(settingsFrom(image));
    setMode('image');
    setViewer(null);
    setDrawerOpen(false);
    if (library) navigate(null);
    composer.current?.setText(image.prompt);
  };

  const handleDeleteImage = async (image: GeneratedImage) => {
    try {
      await api.removeImage(image.id);
      setViewer((v) => {
        if (!v) return v;
        const list = v.list.filter((i) => i.id !== image.id);
        return list.length ? { list, index: Math.min(v.index, list.length - 1) } : null;
      });
      refreshImages();
    } catch (e) {
      setToast(e instanceof Error ? e.message : String(e));
    }
  };

  const startCreating = () => {
    setMode('image');
    navigate(null);
  };

  const selected = status?.models.find((m) => m.name === model);
  const supports = (cap: string) => (selected?.capabilities.length ? selected.capabilities.includes(cap) : null);
  const thinkSupported = supports('thinking');
  const media = { vision: supports('vision'), audio: supports('audio'), model };
  const imageMode = mode === 'image';
  const disabledReason = imageMode
    ? !diffusion
      ? 'Looking for stable-diffusion.cpp…'
      : !diffusion.available
        ? 'sd-cli was not found (see SD_DIR)'
        : !imageSettings.diffusionModel
          ? 'No diffusion model found'
          : null
    : !status
      ? 'Connecting…'
      : !status.running
        ? 'Ollama is not running'
        : !model
          ? 'Choose a model first'
          : null;
  const generating = !!live || !!conv?.generating;
  const showWelcome = !library && !id;
  const chatIds = new Set(conversations.map((c) => c.id));

  return (
    <div className={`app${collapsed ? ' collapsed' : ''}`}>
      <Sidebar
        conversations={conversations}
        currentId={id}
        libraryActive={library}
        open={drawerOpen}
        status={status}
        diffusion={diffusion}
        images={images}
        onClose={() => setDrawerOpen(false)}
        onSelect={select}
        onLibrary={() => {
          go({ page: 'library' });
          setDrawerOpen(false);
        }}
        onOpenImage={(index) => {
          setViewer({ list: images, index });
          setDrawerOpen(false);
        }}
        onDelete={handleDelete}
        onRename={handleRename}
        onSignOut={onSignOut}
      />
      <main
        className="main"
        onDragEnter={(e) => {
          if (!hasFiles(e) || library) return;
          e.preventDefault();
          dragDepth.current++;
          setDragging(true);
        }}
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={(e) => {
          if (!hasFiles(e)) return;
          if (--dragDepth.current <= 0) {
            dragDepth.current = 0;
            setDragging(false);
          }
        }}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          composer.current?.addFiles([...e.dataTransfer.files]);
        }}
      >
        <div className={`aurora${showWelcome ? ' show' : ''}`} aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <header className="topbar">
          <button
            type="button"
            className="icon-btn"
            aria-label="Toggle sidebar"
            onClick={() => (isMobile() ? setDrawerOpen((o) => !o) : setCollapsed((c) => !c))}
          >
            <MenuIcon />
          </button>
          {library ? (
            <span className="topbar-title">Library</span>
          ) : imageMode ? (
            <ImageModelPicker
              status={diffusion}
              value={imageSettings.diffusionModel}
              onChange={(diffusionModel) => setImageSettings((s) => ({ ...s, diffusionModel }))}
            />
          ) : (
            <ModelPicker status={status} model={model} onChange={setModel} />
          )}
          <div className="spacer" />
          {(id || library) && (
            <button type="button" className="icon-btn" aria-label="New chat" title="New chat" onClick={() => select(null)}>
              <PlusIcon />
            </button>
          )}
        </header>

        {library && (
          <div className="scroller">
            <Library images={images} loaded={imagesLoaded} onOpen={(list, index) => setViewer({ list, index })} onCreate={startCreating} />
          </div>
        )}

        <div className="scroller" ref={scrollRef} hidden={library}>
          <div className="thread" ref={contentRef}>
            {showWelcome ? (
              imageMode ? (
                <ImageWelcome
                  status={diffusion}
                  refreshing={diffusionRefreshing}
                  onRefresh={refreshDiffusion}
                  onPick={(prompt) => composer.current?.setText(prompt)}
                />
              ) : (
                <Welcome status={status} refreshing={refreshing} onRefresh={refreshStatus} model={model} onSelect={setModel} />
              )
            ) : !conv ? (
              <div className="center-note">{error ?? <span className="loading-lines"><span /><span /><span /></span>}</div>
            ) : (
              <>
                {conv.messages.map((m, i) =>
                  m.role === 'user' ? (
                    <UserMessage key={i} message={m} />
                  ) : m.mode === 'image' ? (
                    <ImageReply key={i} message={m} onOpen={openImage} />
                  ) : (
                    <AssistantMessage key={i} message={m} />
                  ),
                )}
                {live && (live.kind === 'image' ? <LiveImage live={live} /> : <LiveMessage live={live} />)}
              </>
            )}
          </div>
        </div>

        <div className="composer-wrap" hidden={library}>
          {!atBottom && !showWelcome && (
            <button type="button" className="to-bottom" onClick={() => scrollToBottom(true)} aria-label="Scroll to bottom">
              <ArrowDownIcon size={18} />
            </button>
          )}
          <Composer
            ref={composer}
            onSend={handleSend}
            onStop={stop}
            onError={setToast}
            media={media}
            generating={generating}
            think={think}
            onThinkChange={setThink}
            thinkSupported={thinkSupported}
            disabledReason={disabledReason}
            autoFocusKey={id ?? 'new'}
            mode={mode}
            onModeChange={setMode}
            imageSettings={imageSettings}
            onImageSettingsChange={setImageSettings}
            diffusion={diffusion}
          />
          <p className="disclaimer">
            {imageMode
              ? 'Images are created locally with stable-diffusion.cpp and saved to your library.'
              : 'Runs locally with Ollama. Models can make mistakes — double-check important info.'}
          </p>
        </div>
        {dragging && (
          <div className="drop-zone" aria-hidden>
            <div className="drop-card">
              <div className="drop-icons">
                <ImageIcon size={28} />
                <MicIcon size={28} />
              </div>
              <strong>Drop images or audio here</strong>
              <span>They’ll be attached to your message</span>
            </div>
          </div>
        )}
        {viewer && (
          <ImageViewer
            images={viewer.list}
            index={viewer.index}
            onIndex={(index) => setViewer((v) => (v ? { ...v, index } : v))}
            onClose={() => setViewer(null)}
            onReuse={handleReuse}
            onDelete={handleDeleteImage}
            onOpenChat={(cid) => {
              setViewer(null);
              select(cid);
            }}
            chatExists={(cid) => chatIds.has(cid)}
          />
        )}
        {toast && (
          <div className="toast" role="alert" onClick={() => setToast(null)}>
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}
