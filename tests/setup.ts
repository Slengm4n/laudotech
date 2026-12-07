import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { supabaseMock } from './mocks/supabase'

// Toda importação de '@/lib/supabase' recebe o Supabase falso (nenhuma chamada sai para a rede)
vi.mock('@/lib/supabase', async () => ({ supabase: (await import('./mocks/supabase')).supabaseMock.cliente }))

// Navegação do Next não existe fora do servidor do Next
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

// Toasts viram espiões para os testes conferirem as mensagens
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
  Toaster: () => null,
}))

afterEach(() => {
  cleanup()
  supabaseMock.resetar()
  vi.clearAllMocks()
})
