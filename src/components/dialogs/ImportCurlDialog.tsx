import { createPortal } from 'react-dom'
import { useMemo, useState } from 'react'
import { Check, ClipboardPaste, Info, X } from 'lucide-react'
import { useEscapeKey } from '../../hooks/useEscapeKey'

type ImportCurlDialogProps = {
  title?: string
  description?: string
  callerOptions?: string[]
  onImport: (
    curlText: string,
    callerHost?: string,
  ) => { ok: true } | { ok: false; error: string }
  onClose: () => void
}

export const ImportCurlDialog = ({
  title = 'Add manual request (from cURL)',
  description = 'Use this to add requests that were not captured in the browser trace (e.g. backend-to-backend calls).',
  callerOptions,
  onImport,
  onClose,
}: ImportCurlDialogProps) => {
  const [curlText, setCurlText] = useState('')
  const [selectedCaller, setSelectedCaller] = useState('')
  const [customCaller, setCustomCaller] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEscapeKey(onClose)

  const isEmpty = useMemo(() => !curlText.trim(), [curlText])
  const hasCallerOptions = (callerOptions?.length ?? 0) > 0

  const handleImport = () => {
    const resolvedCaller =
      selectedCaller === '__custom__' ? customCaller.trim() : selectedCaller.trim()
    const caller = resolvedCaller || undefined
    const result = onImport(curlText, caller)
    if (result.ok) {
      onClose()
      return
    }
    setError(result.error)
  }

  const dialogContent = (
    <div className="fixed inset-0 z-[10001] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl rounded-2xl border border-borderMuted bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-borderMuted px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-100">{title}</h2>
            <p className="mt-0.5 text-sm text-gray-400">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-panelMuted hover:text-gray-200"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-3">
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-4 py-3 text-sm text-purple-100">
            <div className="flex items-start gap-2">
              <Info size={16} className="mt-0.5 text-purple-200" />
              <div className="space-y-1">
                <p className="font-medium text-purple-100">When to use this</p>
                <p className="text-purple-100/80">
                  Add a manual request when the trace is missing a call (for example, a backend request that the browser cannot observe).
                  If this represents a service calling another service, set the <span className="font-semibold">Caller</span> below.
                </p>
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-2 text-sm text-gray-200">
            Caller (optional)
            {hasCallerOptions ? (
              <div className="space-y-2">
                <select
                  value={selectedCaller}
                  onChange={(e) => setSelectedCaller(e.target.value)}
                  className="w-full rounded-lg border border-borderMuted bg-panelMuted px-3 py-2 text-sm text-gray-100 focus:border-accent focus:outline-none"
                >
                  <option value="">
                    Use inferred caller (last interaction)
                  </option>
                  {(callerOptions ?? []).map((host) => (
                    <option key={host} value={host}>
                      {host}
                    </option>
                  ))}
                  <option value="__custom__">Custom…</option>
                </select>
                {selectedCaller === '__custom__' && (
                  <input
                    type="text"
                    value={customCaller}
                    onChange={(e) => setCustomCaller(e.target.value)}
                    className="w-full rounded-lg border border-borderMuted bg-panelMuted px-3 py-2 text-sm text-gray-100 focus:border-accent focus:outline-none"
                    placeholder="Service name or host (e.g. api.sympla.com.br)"
                  />
                )}
              </div>
            ) : (
              <input
                type="text"
                value={customCaller}
                onChange={(e) => setCustomCaller(e.target.value)}
                className="w-full rounded-lg border border-borderMuted bg-panelMuted px-3 py-2 text-sm text-gray-100 focus:border-accent focus:outline-none"
                placeholder="Service name or host (e.g. api.sympla.com.br)"
              />
            )}
            <span className="text-xs text-gray-500">
              Controls where the request originates in the diagram/timeline. Leave empty to use the last interaction host.
            </span>
          </label>

          <label className="flex flex-col gap-2 text-sm text-gray-200">
            cURL command
            <textarea
              value={curlText}
              onChange={(e) => {
                setCurlText(e.target.value)
                if (error) setError(null)
              }}
              className="h-40 w-full resize-y rounded-lg border border-borderMuted bg-panelMuted px-3 py-2 font-mono text-xs leading-relaxed text-gray-100 focus:border-accent focus:outline-none"
              placeholder={`curl -X POST 'https://api.example.com/v1/foo' -H 'Content-Type: application/json' -d '{"a":1}'`}
              spellCheck={false}
              autoFocus
            />
          </label>
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-100">
              {error}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                try {
                  navigator.clipboard.readText().then((text) => {
                    if (text) setCurlText(text)
                  })
                } catch {
                  // ignore clipboard read errors
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-borderMuted px-4 py-2 text-sm text-gray-300 transition hover:bg-panelMuted"
              title="Paste from clipboard"
            >
              <ClipboardPaste size={16} />
              Paste
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-borderMuted px-4 py-2 text-sm text-gray-300 transition hover:bg-panelMuted"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={isEmpty}
              className="inline-flex items-center gap-2 rounded-lg border border-purple-400/50 bg-purple-500/15 px-4 py-2 text-sm font-medium text-purple-50 transition hover:bg-purple-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check size={16} />
              Add manual request
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  if (typeof document !== 'undefined') {
    return createPortal(dialogContent, document.body)
  }
  return dialogContent
}

