import React, { useEffect, useRef, useState } from 'react'

export function Artwork({ src, onUnavailable, ...props }) {
  const ref = useRef(null)
  const [failed, setFailed] = useState(null)
  useEffect(() => {
    // A server-rendered image can finish before React attaches its listener.
    const image = ref.current
    if (image && image.complete && image.naturalWidth === 0) setFailed(src)
  }, [src])
  useEffect(() => {
    if (src && failed === src) onUnavailable?.(src)
  }, [failed, src, onUnavailable])
  if (!src || src === failed) return null
  return (
    <img ref={ref} {...props} src={src} alt="" onError={() => setFailed(src)} />
  )
}
