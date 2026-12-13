import { useEffect, useRef, useState } from "react";
import { getProxiedBookCoverUrl } from "~/lib/book-cover";

type Props = {
  title: string;
  author?: string;
  coverColor: string;
  coverUrl?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

export function BookCover({
  title,
  author,
  coverColor,
  coverUrl,
  size = "md",
  className = "",
}: Props) {
  const proxiedUrl = getProxiedBookCoverUrl(coverUrl);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<"idle" | "loaded" | "error">(
    proxiedUrl ? "idle" : "error",
  );

  useEffect(() => {
    if (!proxiedUrl) {
      setStatus("error");
      return;
    }
    const img = imgRef.current;
    if (img && img.complete) {
      setStatus(img.naturalWidth > 0 ? "loaded" : "error");
    } else {
      setStatus("idle");
    }
  }, [proxiedUrl]);

  const showImage = Boolean(proxiedUrl && status !== "error");

  return (
    <div
      className={`book-cover book-cover-${size} ${showImage ? "has-photo" : "is-fallback"} ${status === "loaded" ? "is-loaded" : ""} ${className}`.trim()}
      style={{ backgroundColor: coverColor || "#657457" }}
    >
      <span className="book-cover-spine" aria-hidden="true" />
      {showImage ? (
        <img
          ref={imgRef}
          src={proxiedUrl}
          alt={`Capa de ${title}`}
          decoding="async"
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("error")}
        />
      ) : null}
      {(!showImage || status !== "loaded") && (
        <div className="book-cover-fallback" aria-hidden={showImage}>
          <span className="book-cover-title">{title}</span>
          {author && size === "lg" && (
            <span className="book-cover-author">{author}</span>
          )}
        </div>
      )}
    </div>
  );
}
