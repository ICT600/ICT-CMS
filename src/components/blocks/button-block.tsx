import { blockButtonClasses, Section } from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type ButtonBlockProps = {
  text: string;
  url: string;
  variant: "primary" | "secondary";
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

export function ButtonBlock({
  text,
  url,
  variant,
  background,
  paddingY,
  align,
}: ButtonBlockProps) {
  if (!text) return null;

  return (
    <Section background={background} paddingY={paddingY} align={align}>
      <a href={url || "#"} className={blockButtonClasses(background, variant)}>
        {text}
      </a>
    </Section>
  );
}
