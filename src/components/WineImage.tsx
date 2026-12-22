import { useState } from 'react';
import { IconWine } from './Icons';

interface Props {
  src?: string;
  photoData?: string;
  alt: string;
  className?: string;
  iconClassName?: string;
}

export default function WineImage({ src, photoData, alt, className = '', iconClassName = 'h-8 w-8' }: Props) {
  const source = photoData || src;
  const [failed, setFailed] = useState(false);

  if (!source || failed) {
    return (
      <div className={`flex items-center justify-center bg-stone-800 text-stone-600 ${className}`}>
        <IconWine className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={source}
      alt={alt}
      loading="lazy"
      className={`object-cover ${className}`}
      onError={() => setFailed(true)}
    />
  );
}