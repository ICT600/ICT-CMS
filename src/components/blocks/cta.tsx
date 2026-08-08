import {
  blockButtonClasses,
  centreWhen,
  mutedTextClass,
  Section,
} from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type CtaProps = {
  heading: string;
  description: string;
  buttonText: string;
  buttonUrl: string;
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

export function Cta({
  heading,
  description,
  buttonText,
  buttonUrl,
  background,
  paddingY,
  align,
}: CtaProps) {
  return (
    <Section background={background} paddingY={paddingY} align={align}>
      <div className={`max-w-2xl ${centreWhen(align)}`}>
        <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {heading}
        </h2>
        {description ? (
          <p className={`mt-3 text-pretty ${mutedTextClass}`}>{description}</p>
        ) : null}
        {buttonText ? (
          <div className="mt-7">
            <a
              href={buttonUrl || "#"}
              className={blockButtonClasses(background, "primary")}
            >
              {buttonText}
            </a>
          </div>
        ) : null}
      </div>
    </Section>
  );
}
