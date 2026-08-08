import { centreWhen, mutedTextClass, Section } from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type ImageBlockProps = {
  src: string;
  alt: string;
  caption: string;
  width: "narrow" | "wide" | "full";
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

const WIDTH_CLASSES: Record<ImageBlockProps["width"], string> = {
  narrow: "max-w-md",
  wide: "max-w-3xl",
  full: "max-w-none",
};

export function ImageBlock({
  src,
  alt,
  caption,
  width,
  background,
  paddingY,
  align,
}: ImageBlockProps) {
  return (
    <Section background={background} paddingY={paddingY} align={align}>
      <figure className={`${WIDTH_CLASSES[width]} ${centreWhen(align)}`}>
        {src ? (
          // A plain <img> rather than next/image: the source is arbitrary user
          // input with no known dimensions. We revisit this in Phase 10, when
          // uploads give us real width and height to work with.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt}
            className="h-auto w-full rounded-xl object-cover"
          />
        ) : (
          <div className="grid aspect-video w-full place-items-center rounded-xl border border-dashed border-current/25">
            <span className={`text-sm ${mutedTextClass}`}>No image selected</span>
          </div>
        )}
        {caption ? (
          <figcaption className={`mt-3 text-sm ${mutedTextClass}`}>
            {caption}
          </figcaption>
        ) : null}
      </figure>
    </Section>
  );
}
