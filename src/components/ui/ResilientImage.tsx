import { useState } from 'react';
import { Landmark } from 'lucide-react';

interface ResilientImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#142C45] via-[#1C3D5E] to-[#21A69A]/70 text-white/90 p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Landmark className="w-8 h-8 opacity-80 mb-2" />
        <span className="text-xs font-medium text-center opacity-90 max-w-[180px] truncate">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
