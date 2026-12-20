import type { ReactNode } from 'react'

export function FullPageMessage({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        {title && <h1 className="mb-2 text-2xl font-semibold">{title}</h1>}
        <div className="text-muted">{children}</div>
      </div>
    </div>
  )
}
