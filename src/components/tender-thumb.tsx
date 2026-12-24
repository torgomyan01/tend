"use client";

import { BriefcaseBusiness } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  src: string | null;
  alt: string;
  className?: string;
};

export function TenderThumb({ src, alt, className }: Props) {
  const [failed, setFailed] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setFailed(false);
    const img = imageRef.current;
    if (img?.complete && img.naturalWidth === 0) {
      setFailed(true);
    }
  }, [src]);

  if (!src || failed) {
    return (
      <div className="grid aspect-4/3 w-full place-items-center text-slate-400">
        <BriefcaseBusiness className="size-10" aria-hidden />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imageRef}
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
