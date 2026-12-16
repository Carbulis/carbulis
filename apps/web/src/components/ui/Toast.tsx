import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'

type Kind = 'ok' | 'info' | 'warn'
interface T { id: number; kind: Kind; text: string }
const C = createContext<(text: string, kind?: Kind) => void>(() => {})
export const useToast = () => useContext(C)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([])
  const push = useCallback((text: string, kind: Kind = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((l) => [...l, { id, kind, text }])
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 6000)
  }, [])
  const Icon = { ok: CheckCircle2, info: Info, warn: TriangleAlert }
  return (
    <C.Provider value={push}>
      {children}
      <div className="fixed bottom-20 md:bottom-4 right-4 left-4 md:left-auto z-[3000] flex flex-col gap-2 md:w-96" role="status" aria-live="polite">
        {items.map((t) => {
          const I = Icon[t.kind]
          return (
            <div key={t.id} className="flex items-start gap-3 rounded-lg border border-line bg-card p-3 shadow-md">
              <I className={`mt-0.5 size-5 shrink-0 ${t.kind === 'warn' ? 'text-warn' : 'text-brand'}`} aria-hidden />
              <p className="flex-1 text-sm">{t.text}</p>
              <button className="p-1 -m-1 text-muted" aria-label="Fermer la notification" onClick={() => setItems((l) => l.filter((x) => x.id !== t.id))}><X className="size-4" /></button>
            </div>
          )
        })}
      </div>
    </C.Provider>
  )
}
