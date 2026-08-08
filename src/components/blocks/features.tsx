import { centreWhen, mutedTextClass, Section } from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type FeatureItem = { title: string; description: string };

export type FeaturesProps = {
  title: string;
  description: string;
  columns: "2" | "3" | "4";
  items: FeatureItem[];
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

// One column on phones, widening at each breakpoint. Written out in full so
// Tailwind can see every class.
const COLUMN_CLASSES: Record<FeaturesProps["columns"], string> = {
  "2": "sm:grid-cols-2",
  "3": "sm:grid-cols-2 lg:grid-cols-3",
  "4": "sm:grid-cols-2 lg:grid-cols-4",
};

export function Features({
  title,
  description,
  columns,
  items,
  background,
  paddingY,
  align,
}: FeaturesProps) {
  return (
    <Section background={background} paddingY={paddingY} align={align}>
      {title || description ? (
        <div className={`max-w-2xl ${centreWhen(align)}`}>
          {title ? (
            <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              {title}
            </h2>
          ) : null}
          {description ? (
            <p className={`mt-3 text-pretty ${mutedTextClass}`}>{description}</p>
          ) : null}
        </div>
      ) : null}

      {items.length > 0 ? (
        <div
          className={`mt-10 grid grid-cols-1 gap-5 ${COLUMN_CLASSES[columns]}`}
        >
          {items.map((item, index) => (
            <div
              key={index}
              className="rounded-xl border border-current/15 p-5 text-left"
            >
              <h3 className="font-semibold">{item.title}</h3>
              {item.description ? (
                <p className={`mt-2 text-sm text-pretty ${mutedTextClass}`}>
                  {item.description}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </Section>
  );
}
