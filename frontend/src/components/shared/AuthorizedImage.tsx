import { useEffect, useState } from 'react'
import { apiClient } from '@/api/client'
import { Skeleton } from '@/components/ui/feedback'

export function AuthorizedImage({
  fileUrl,
  alt,
  className = 'h-32 w-full rounded-lg object-cover',
}: {
  fileUrl: string
  alt: string
  className?: string
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    let objectUrl: string | null = null

    async function load() {
      try {
        // Strip origin if absolute URI points to API base so Axios interceptor attaches JWT
        const relativePath = fileUrl.replace(/^https?:\/\/[^/]+\/api\/v1/, '')
        const res = await apiClient.get<Blob>(relativePath, { responseType: 'blob' })
        if (!active) return
        objectUrl = URL.createObjectURL(res.data)
        setSrc(objectUrl)
      } catch {
        if (active) setFailed(true)
      }
    }

    void load()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [fileUrl])

  if (failed) {
    return (
      <div className="flex h-32 items-center justify-center rounded-lg border bg-slate-100 text-xs text-slate-500">
        Image unavailable
      </div>
    )
  }
  if (!src) return <Skeleton className="h-32 w-full" />
  return <img src={src} alt={alt} className={className} />
}
