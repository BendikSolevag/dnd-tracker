import { useState } from 'react'

export function Avatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) }

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt=""
        style={style}
        className="shrink-0 rounded-full object-cover"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
      />
    )
  }
  return (
    <span
      aria-hidden
      style={style}
      className="grid shrink-0 place-items-center rounded-full bg-surface-2 font-semibold text-muted"
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
