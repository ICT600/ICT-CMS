import { centreWhen, mutedTextClass, Section } from "@/components/blocks/section";
import type { Alignment, Background, Padding } from "@/lib/blocks/schema";

export type TestimonialItem = { quote: string; author: string; role: string };

export type TestimonialsProps = {
  title: string;
  items: TestimonialItem[];
  background: Background;
  paddingY: Padding;
  align: Alignment;
};

export function Testimonials({
  title,
  items,
  background,
  paddingY,
  align,
}: TestimonialsProps) {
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
        <div
          className={`grid grid-cols-1 gap-5 md:grid-cols-2 ${title ? "mt-10" : ""} ${
            items.length === 1 ? "md:grid-cols-1 md:max-w-2xl md:mx-auto" : ""
          }`}
        >
          {items.map((item, index) => (
            <figure
              key={index}
              className="rounded-xl border border-current/15 p-6 text-left"
            >
              <blockquote className="text-pretty">
                &ldquo;{item.quote}&rdquo;
              </blockquote>
              {item.author || item.role ? (
                <figcaption className={`mt-4 text-sm ${mutedTextClass}`}>
                  {item.author}
                  {item.author && item.role ? " — " : ""}
                  {item.role}
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      ) : null}
    </Section>
  );
}
