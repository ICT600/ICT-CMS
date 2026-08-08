import type { ReactNode } from "react";

import { ButtonBlock, type ButtonBlockProps } from "@/components/blocks/button-block";
import { Cta, type CtaProps } from "@/components/blocks/cta";
import { Features, type FeaturesProps } from "@/components/blocks/features";
import { Heading, type HeadingProps } from "@/components/blocks/heading";
import { Hero, type HeroProps } from "@/components/blocks/hero";
import { ImageBlock, type ImageBlockProps } from "@/components/blocks/image-block";
import { Stats, type StatsProps } from "@/components/blocks/stats";
import { Testimonials, type TestimonialsProps } from "@/components/blocks/testimonials";
import { Text, type TextProps } from "@/components/blocks/text";

/**
 * Maps a component type in the page JSON to the React component that draws it.
 *
 * The casts below are the one place where dynamic data meets typed props. They
 * are safe because nothing reaches here without passing through
 * `normalizeProps`, which rebuilds the props object field by field from the
 * definition in `schema.ts`. If a definition and a component's prop type ever
 * disagree, that mismatch shows up here rather than as a runtime crash.
 *
 * These are ordinary presentational components with no hooks or state, so the
 * same ones render on the server for the public site and in the browser for
 * the editor canvas.
 */
export const BLOCK_COMPONENTS: Record<
  string,
  (props: Record<string, unknown>) => ReactNode
> = {
  hero: (props) => <Hero {...(props as unknown as HeroProps)} />,
  heading: (props) => <Heading {...(props as unknown as HeadingProps)} />,
  text: (props) => <Text {...(props as unknown as TextProps)} />,
  button: (props) => <ButtonBlock {...(props as unknown as ButtonBlockProps)} />,
  image: (props) => <ImageBlock {...(props as unknown as ImageBlockProps)} />,
  features: (props) => <Features {...(props as unknown as FeaturesProps)} />,
  stats: (props) => <Stats {...(props as unknown as StatsProps)} />,
  testimonials: (props) => (
    <Testimonials {...(props as unknown as TestimonialsProps)} />
  ),
  cta: (props) => <Cta {...(props as unknown as CtaProps)} />,
};

export function getBlockComponent(type: string) {
  return BLOCK_COMPONENTS[type];
}
