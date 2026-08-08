import {
  blockButtonClasses,
  centreWhen,
  mutedTextClass,
  Section,
} from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type HeroProps = {
  heading: string;
  description: string;
  buttonText: string;
  buttonUrl: string;
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

export function Hero({
  heading,
  description,
  buttonText,
  buttonUrl,
  background,
  paddingY,
  align,
}: HeroProps) {
  return (
    <Section background={background} paddingY={paddingY} align={align}>
      <div className={`max-w-3xl ${centreWhen(align)}`}>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {heading}
        </h1>
        {description ? (
          <p className={`mt-5 text-lg text-pretty ${mutedTextClass}`}>
            {description}
          </p>
        ) : null}
        {buttonText ? (
          <div className="mt-8">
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
