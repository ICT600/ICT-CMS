import { centreWhen, Section } from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type HeadingProps = {
  text: string;
  level: "h2" | "h3";
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

export function Heading({
  text,
  level,
  background,
  paddingY,
  align,
}: HeadingProps) {
  // Rendering the correct tag matters for document outline and screen readers,
  // so the level is a real element choice, not just a font size.
  const Tag = level === "h3" ? "h3" : "h2";

  return (
    <Section background={background} paddingY={paddingY} align={align}>
      <Tag
        className={`max-w-3xl text-balance ${centreWhen(align)} ${
          level === "h3"
            ? "text-xl font-semibold tracking-tight sm:text-2xl"
            : "text-2xl font-semibold tracking-tight sm:text-3xl"
        }`}
      >
        {text}
      </Tag>
    </Section>
  );
}
