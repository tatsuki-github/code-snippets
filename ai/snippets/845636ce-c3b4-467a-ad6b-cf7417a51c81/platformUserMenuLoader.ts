/**
 * Canonical loader for the auth-served platform user-menu widget.
 *
 * Consumer apps copy this file into their frontend (e.g. src/lib/) and call
 * `loadPlatformUserMenu(authBaseUrl)` once, then `mount(host, config)`.
 *
 * The widget bundle (React + styles) is fetched from the auth origin at runtime,
 * so apps always render the latest deployed menu without rebuilding.
 *
 * Source of truth: narekomu-ai-auth/shared_components/usermenu/src/loader.
 * Keep the config types below in sync with PlatformUserMenuConfig in the widget.
 */

export type PlatformUserMenuRole = 'admin' | 'owner' | 'user';
export type PlatformUserMenuRestrictTo =
  | PlatformUserMenuRole
  | readonly PlatformUserMenuRole[];

export type PlatformUserMenuTriggerAppearance = {
  bubbleBackground?: string;
  bubbleColor?: string;
  nameColor?: string;
  showName?: boolean;
  namePosition?: 'left' | 'right';
  nameClassName?: string;
};

/** Serializable menu item. `icon` is a registry key or `pack/ExportName`; `action` maps to `actions`. */
export type PlatformDeclarativeMenuItem = {
  id: string;
  label: string;
  icon?: string;
  href?: string;
  action?: string;
  visible?: boolean;
  restrictTo?: PlatformUserMenuRestrictTo;
  variant?: 'default' | 'danger';
  disabled?: boolean;
};

export type PlatformDeclarativeSelectOption = { value: string; label: string };

/**
 * Serializable `<select>` control. On change, the handler keyed by `action`
 * is invoked with the newly selected value (string).
 */
export type PlatformDeclarativeSelectControl = {
  id: string;
  label?: string;
  options: PlatformDeclarativeSelectOption[];
  value?: string;
  disabled?: boolean;
  placeholder?: string;
  action?: string;
};

type PlatformDeclarativeMenuSectionBase = {
  id: string;
  title?: string;
  visible?: boolean;
  restrictTo?: PlatformUserMenuRestrictTo;
};

/** Tile-list section (links / buttons). */
export type PlatformDeclarativeMenuItemSection = PlatformDeclarativeMenuSectionBase & {
  items: PlatformDeclarativeMenuItem[];
  controls?: never;
};

/** Section of `<select>` controls (e.g. a workspace / group picker). */
export type PlatformDeclarativeMenuControlsSection = PlatformDeclarativeMenuSectionBase & {
  controls: PlatformDeclarativeSelectControl[];
  items?: never;
};

export type PlatformDeclarativeMenuSection =
  | PlatformDeclarativeMenuItemSection
  | PlatformDeclarativeMenuControlsSection;

export type PlatformUserMenuConfig = {
  user: { email: string; name?: string };
  roleLabel?: string;
  appearance?: PlatformUserMenuTriggerAppearance;
  menuAccess?: { roles: readonly PlatformUserMenuRole[] };
  sections?: PlatformDeclarativeMenuSection[];
  actions?: Record<string, (event: unknown) => void>;
  support?: { visible?: boolean; workspaceId?: string };
  authBaseUrl?: string;
  app?: string;
  onSwitchAccount?: () => void;
  onSignOut?: () => void;
};

export type PlatformUserMenuInstance = {
  update: (next: Partial<PlatformUserMenuConfig>) => void;
  unmount: () => void;
};

export type PlatformUserMenuApi = {
  mount: (host: HTMLElement, config: PlatformUserMenuConfig) => PlatformUserMenuInstance;
  version: string;
};

type WidgetManifest = {
  js: string;
  jsModule?: string;
  version: string;
  integrity?: { js?: string; jsModule?: string };
};

export type PlatformUserMenuLoadOptions = {
  /**
   * `classic` (default): IIFE at `manifest.js` — existing product loaders.
   * `module`: ESM at `manifest.jsModule` — pack/ExportName icons (Studio, Admin).
   */
  script?: 'classic' | 'module';
};

let cachedLoad: Promise<PlatformUserMenuApi> | null = null;

function readGlobal(): PlatformUserMenuApi | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { NarekomuPlatformUI?: PlatformUserMenuApi }).NarekomuPlatformUI;
}

function injectScript(src: string, integrity: string | undefined, asModule: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    if (asModule) el.type = 'module';
    el.src = src;
    el.async = true;
    if (asModule || integrity) el.crossOrigin = 'anonymous';
    if (integrity) el.integrity = integrity;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load platform-ui widget: ${src}`));
    document.head.appendChild(el);
  });
}

function resolveManifestAsset(
  manifest: WidgetManifest,
  asModule: boolean,
): { file: string; integrity?: string; asModule: boolean } {
  if (asModule && manifest.jsModule) {
    return { file: manifest.jsModule, integrity: manifest.integrity?.jsModule, asModule: true };
  }
  return { file: manifest.js, integrity: manifest.integrity?.js, asModule: false };
}

/**
 * Load (once) the platform user-menu widget from the auth origin.
 * Resolves with the mount API. Repeated calls share a single in-flight/cached load.
 */
export function loadPlatformUserMenu(
  authBaseUrl: string,
  options?: PlatformUserMenuLoadOptions,
): Promise<PlatformUserMenuApi> {
  const existing = readGlobal();
  if (existing) return Promise.resolve(existing);
  if (cachedLoad) return cachedLoad;

  const asModule = options?.script === 'module';
  const base = authBaseUrl.replace(/\/+$/, '');
  cachedLoad = fetch(`${base}/static/platform-ui/manifest.json`, { cache: 'no-store' })
    .then((res) => {
      if (!res.ok) throw new Error(`platform-ui manifest request failed: ${res.status}`);
      return res.json() as Promise<WidgetManifest>;
    })
    .then((manifest) => {
      const resolved = resolveManifestAsset(manifest, asModule);
      const src = /^https?:\/\//i.test(resolved.file) ? resolved.file : `${base}${resolved.file}`;
      return injectScript(src, resolved.integrity, resolved.asModule);
    })
    .then(() => {
      const api = readGlobal();
      if (!api) throw new Error('NarekomuPlatformUI global missing after widget load');
      return api;
    })
    .catch((err) => {
      cachedLoad = null;
      throw err;
    });

  return cachedLoad;
}
