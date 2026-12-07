import Image from 'next/image'
import { ILLUSTRATIONS, type IllustrationName } from '@/lib/illustrations'

interface IllustrationProps {
  name: IllustrationName
  alt: string
  className?: string
  preload?: boolean
}

/** Ilustración Icons8 (PNG monocromo). Tamaño intrínseco real; el tamaño visible se controla con CSS. */
export function Illustration({ name, alt, className = '', preload }: IllustrationProps) {
  const { width, height } = ILLUSTRATIONS[name]
  return (
    <Image
      src={`/illustrations/${name}.png`}
      alt={alt}
      width={width}
      height={height}
      preload={preload}
      className={className}
      style={{ maxWidth: '100%', height: 'auto' }}
    />
  )
}
