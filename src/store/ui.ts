import { create } from 'zustand'

type Theme = 'dark' | 'light'

interface UiState {
  theme: Theme
  paletteOpen: boolean
  setTheme(t: Theme): void
  toggleTheme(): void
  setPalette(o: boolean): void
}

export const useUi = create<UiState>((set, get) => ({
  theme: (localStorage.getItem('glassy-theme') as Theme) || 'dark',
  paletteOpen: false,
  setTheme(t) {
    localStorage.setItem('glassy-theme', t)
    document.documentElement.classList.toggle('dark', t === 'dark')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0b1020' : '#eef0f7')
    set({ theme: t })
  },
  toggleTheme() {
    get().setTheme(get().theme === 'dark' ? 'light' : 'dark')
  },
  setPalette: (o) => set({ paletteOpen: o }),
}))
