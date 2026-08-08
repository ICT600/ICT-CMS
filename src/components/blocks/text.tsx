import { centreWhen, mutedTextClass, Section } from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type TextProps = {
  content: string;
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

export function Text({ content, background, paddingY, align }: TextProps) {
  // Blank lines start a new paragraph. Splitting on them and rendering real
  // <p> elements keeps us from ever putting user text through
  // dangerouslySetInnerHTML - the content stays text, never markup.
  const paragraphs = content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <Section background={background} paddingY={paddingY} align={align}>
      <div className={`max-w-3xl space-y-4 ${centreWhen(align)}`}>
        {paragraphs.map((paragraph, index) => (
          <p key={index} className={`text-base text-pretty ${mutedTextClass}`}>
            {paragraph}
          </p>
        ))}
      </div>
    </Section>
  );
}
