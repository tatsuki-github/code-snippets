/**
 * Loader for the auth-served platform user-menu widget.
 *
 * Copied from the canonical source:
 *   narekomu-ai-auth/shared_components/usermenu/src/loader/platformUserMenuLoader.ts
 * Keep in sync when the widget config surface changes.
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
};

export type PlatformDeclarativeMenuSection = {
  id: string;
  title?: string;
  visible?: boolean;
  restrictTo?: PlatformUserMenuRestrictTo;
  items: PlatformDeclarativeMenuItem[];
};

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
      const file = asModule ? manifest.jsModule : manifest.js;
      if (!file) {
        throw new Error(asModule ? 'platform-ui manifest missing jsModule' : 'platform-ui manifest missing js');
      }
      const integrity = asModule ? manifest.integrity?.jsModule : manifest.integrity?.js;
      const src = /^https?:\/\//i.test(file) ? file : `${base}${file}`;
      return injectScript(src, integrity, asModule);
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
