export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'adasewa-theme';

function applyDomTheme(nextMode: ThemeMode): void {
	if (typeof document === 'undefined') return;
	const isDark = nextMode === 'dark';
	document.documentElement.classList.toggle('dark', isDark);
	document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
}

function createThemeStore() {
	let mode = $state<ThemeMode>('light');
	let hydrated = $state<boolean>(false);

	function readStoredMode(): ThemeMode {
		if (typeof window === 'undefined') return 'light';
		try {
			return window.localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
		} catch {
			return 'light';
		}
	}

	function setMode(nextMode: ThemeMode): void {
		mode = nextMode;
		applyDomTheme(nextMode);
		if (typeof window !== 'undefined') {
			try {
				window.localStorage.setItem(STORAGE_KEY, nextMode);
			} catch {
				// Abaikan jika storage tidak tersedia
			}
		}
	}

	function toggle(): void {
		const currentlyDark =
			typeof document !== 'undefined'
				? document.documentElement.classList.contains('dark')
				: mode === 'dark';
		setMode(currentlyDark ? 'light' : 'dark');
	}

	function hydrate(): () => void {
		if (typeof window === 'undefined') return () => {};
		const stored = readStoredMode();
		mode = stored;
		hydrated = true;
		applyDomTheme(stored);

		const handleStorage = (event: StorageEvent): void => {
			if (event.key !== STORAGE_KEY) return;
			const synced: ThemeMode = event.newValue === 'dark' ? 'dark' : 'light';
			mode = synced;
			applyDomTheme(synced);
		};

		window.addEventListener('storage', handleStorage);
		return () => {
			window.removeEventListener('storage', handleStorage);
		};
	}

	return {
		get mode(): ThemeMode {
			return mode;
		},
		get isDark(): boolean {
			return mode === 'dark';
		},
		get hydrated(): boolean {
			return hydrated;
		},
		setMode,
		toggle,
		hydrate
	};
}

export const themeStore = createThemeStore();
