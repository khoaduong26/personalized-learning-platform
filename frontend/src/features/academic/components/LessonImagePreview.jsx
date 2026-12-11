import { useEffect, useRef } from 'react'

export default function LessonImagePreview({ image }) {
  const element = useRef(null)
  const { file } = image

  useEffect(() => {
    if (!file) return
    const previewUrl = URL.createObjectURL(file)
    element.current.src = previewUrl
    return () => URL.revokeObjectURL(previewUrl)
  }, [file])

  return <img ref={element} src={image.url} alt={image.altText || ''} />
}
