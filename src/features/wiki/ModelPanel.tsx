import * as Dialog from '@radix-ui/react-dialog'
import { lazy, Suspense, useRef, useState } from 'react'
import { ErrorNote } from '@/components/ErrorNote'
import type { WikiPage } from './api'
import { formatMm, isFigureType, PRINT_SCALE, printHeightMm } from './figure'
import { useModelGeometry, useRemoveModel, useUploadModel, useWikiModel } from './modelApi'
import { buildScaledStl } from './stl'

const ModelViewer = lazy(() => import('./ModelViewer'))

/** Larger models wait for a click, to spare phones and the storage plan's traffic. */
const AUTO_LOAD_BYTES = 15 * 1024 * 1024

function formatMb(bytes: number): string {
  return `${Math.max(0.1, bytes / 1024 / 1024).toFixed(1)} MB`
}

function saveFile(content: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'model/stl' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The page's miniature: view it, download it at print size, upload or remove it. */
export function ModelPanel({ page }: { page: WikiPage }) {
  const { data: model, isPending, error } = useWikiModel(page)
  const upload = useUploadModel(page)
  const remove = useRemoveModel(page)
  const picker = useRef<HTMLInputElement>(null)
  const [confirmingRemove, setConfirmingRemove] = useState(false)
  const busy = upload.isPending || remove.isPending

  // A model stays reachable if the page's type is changed later.
  if (!isFigureType(page.type) && !model) return null

  return (
    <section aria-labelledby="model-heading">
      <h3 id="model-heading" className="mb-1 font-sans text-xs font-medium uppercase tracking-wide text-muted">
        Miniature
      </h3>
      {isPending && <p className="text-muted">Loading…</p>}
      <ErrorNote error={error} />

      {model && <Model key={model.storage_path} page={page} model={model} />}

      {!isPending && !error && (
        <div className="mt-2 grid gap-2">
          {!model && <p className="text-muted">No 3D model yet. Upload an STL file, up to 50 MB.</p>}
          <input
            ref={picker}
            type="file"
            accept=".stl,model/stl"
            className="hidden"
            aria-label="STL file"
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Lets the same file be picked again after an error.
              event.target.value = ''
              if (file) upload.mutate(file)
            }}
          />
          <div className="flex flex-wrap gap-2">
            {confirmingRemove && model ? (
              <>
                <button type="button" className="btn" onClick={() => setConfirmingRemove(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={() => remove.mutate(undefined, { onSuccess: () => setConfirmingRemove(false) })}
                >
                  Remove model
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn" disabled={busy} onClick={() => picker.current?.click()}>
                  {upload.isPending ? 'Uploading…' : model ? 'Replace' : 'Upload model'}
                </button>
                {model && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-danger"
                    disabled={busy}
                    onClick={() => setConfirmingRemove(true)}
                  >
                    Remove
                  </button>
                )}
              </>
            )}
          </div>
          <ErrorNote error={upload.error ?? remove.error} />
        </div>
      )}
    </section>
  )
}

function Model({
  page,
  model,
}: {
  page: WikiPage
  model: { storage_path: string; file_name: string; size_bytes: number }
}) {
  const [wanted, setWanted] = useState(model.size_bytes <= AUTO_LOAD_BYTES)
  const [downloadError, setDownloadError] = useState<unknown>(null)
  const { data: geometry, error } = useModelGeometry(model.storage_path, wanted)
  const heightMm = page.height_cm === null ? null : printHeightMm(page.height_cm)

  function download() {
    if (!geometry || heightMm === null) return
    setDownloadError(null)
    try {
      const stl = buildScaledStl(geometry.getAttribute('position').array, heightMm)
      saveFile(stl, `${page.slug}-${Number(heightMm.toFixed(1))}mm.stl`)
    } catch (error) {
      setDownloadError(error)
    }
  }

  const loading = <p className="grid h-full place-items-center text-muted">Loading model…</p>

  return (
    <Dialog.Root>
      <div className="card overflow-hidden">
        <div className="aspect-square bg-surface-2">
          {geometry ? (
            <Suspense fallback={loading}>
              <ModelViewer geometry={geometry} label={page.title} />
            </Suspense>
          ) : error ? (
            <div className="p-3">
              <ErrorNote error={error} />
            </div>
          ) : wanted ? (
            loading
          ) : (
            <div className="grid h-full place-items-center">
              <button type="button" className="btn" onClick={() => setWanted(true)}>
                Load model ({formatMb(model.size_bytes)})
              </button>
            </div>
          )}
        </div>
        <div className="grid gap-2 border-t border-border p-3">
          {heightMm === null ? (
            <p className="text-muted">Edit the page and set a height to download this at print size.</p>
          ) : (
            <p className="text-muted">
              Prints {formatMm(heightMm)} tall (1:{PRINT_SCALE})
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Dialog.Trigger className="btn" disabled={!geometry}>
              Enlarge
            </Dialog.Trigger>
            <button type="button" className="btn" disabled={!geometry || heightMm === null} onClick={download}>
              Download STL
            </button>
          </div>
          <ErrorNote error={downloadError} />
        </div>
      </div>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="card fixed inset-4 z-50 flex flex-col overflow-hidden shadow-xl sm:inset-8">
          <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <Dialog.Title className="truncate text-xl font-semibold">{page.title}</Dialog.Title>
              <Dialog.Description className="text-sm text-muted">Drag to turn, scroll or pinch to zoom.</Dialog.Description>
            </div>
            <Dialog.Close className="btn">Close</Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 bg-surface-2">
            {geometry && (
              <Suspense fallback={loading}>
                <ModelViewer geometry={geometry} label={page.title} captureScroll />
              </Suspense>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
