import { centreWhen, mutedTextClass, Section } from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type StatItem = { value: string; label: string };

export type StatsProps = {
  title: string;
  items: StatItem[];
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

export function Stats({
  title,
  items,
  background,
  paddingY,
  align,
}: StatsProps) {
  return (
    <Section background={background} paddingY={paddingY} align={align}>
      {title ? (
        <h2
          className={`max-w-2xl text-2xl font-semibold tracking-tight text-balance sm:text-3xl ${centreWhen(align)}`}
        >
          {title}
        </h2>
      ) : null}

      {items.length > 0 ? (
        <dl
          className={`grid grid-cols-2 gap-8 lg:grid-cols-4 ${title ? "mt-10" : ""}`}
        >
          {items.map((item, index) => (
            <div key={index}>
              <dt className="text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                {item.value}
              </dt>
              <dd className={`mt-1 text-sm ${mutedTextClass}`}>{item.label}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Section>
  );
}
