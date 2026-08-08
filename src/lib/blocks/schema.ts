/**
 * The component schema.
 *
 * This file is PURE DATA - no React, no database. It describes what components
 * exist, what props each one takes, and what a new one starts out as.
 *
 * Three very different consumers read from here, which is why it is separate
 * from the React components themselves:
 *
 *   1. The renderer  - to know how to draw a component
 *   2. The editor    - to build the properties panel automatically (Phase 6)
 *   3. The AI        - to know what it is allowed to produce (Phase 7)
 *
 * Because the AI reads these definitions, adding a component here is all that
 * is needed for the AI to start using it. And because the definitions are the
 * only thing we accept, the AI cannot invent props we never defined.
 */

// ---------------------------------------------------------------------------
// Shared style vocabulary
// ---------------------------------------------------------------------------

export const BACKGROUNDS = ["white", "neutral", "dark", "accent"] as const;
export const PADDINGS = ["none", "sm", "md", "lg", "xl"] as const;
export const ALIGNMENTS = ["left", "center"] as const;
export const VISIBILITIES = ["all", "hideOnMobile", "mobileOnly"] as const;

export type Background = (typeof BACKGROUNDS)[number];
export type Padding = (typeof PADDINGS)[number];
export type Alignment = (typeof ALIGNMENTS)[number];
export type Visibility = (typeof VISIBILITIES)[number];

// ---------------------------------------------------------------------------
// Field types - how the editor renders an input for each prop
// ---------------------------------------------------------------------------

export type SelectOption = { value: string; label: string };

export type PropField =
  | {
      name: string;
      label: string;
      type: "text" | "textarea" | "url" | "image";
      placeholder?: string;
    }
  | { name: string; label: string; type: "select"; options: SelectOption[] }
  /**
   * A repeatable group, e.g. the cards in a Features block.
   * `fields` must contain only scalar field types - groups do not nest.
   */
  | {
      name: string;
      label: string;
      type: "items";
      itemLabel: string;
      fields: PropField[];
      max: number;
    };

export type ComponentDefinition = {
  type: string;
  label: string;
  description: string;
  fields: PropField[];
  /** Props a newly inserted component starts with. */
  defaults: Record<string, unknown>;
};

// ---------------------------------------------------------------------------
// The page document
// ---------------------------------------------------------------------------

export type ComponentNode = {
  id: string;
  type: string;
  props: Record<string, unknown>;
  /**
   * Reserved for container components that hold other components. Nothing
   * uses it yet, but the renderer and parser handle it, so adding a Container
   * block later will not require reshaping every stored page.
   */
  children?: ComponentNode[];
};

export type PageDocument = {
  type: "page";
  children: ComponentNode[];
};

export const EMPTY_PAGE_DOCUMENT: PageDocument = { type: "page", children: [] };

// ---------------------------------------------------------------------------
// Reusable style fields - every block gets these, so define them once
// ---------------------------------------------------------------------------

const backgroundField: PropField = {
  name: "background",
  label: "Background",
  type: "select",
  options: [
    { value: "white", label: "White" },
    { value: "neutral", label: "Light grey" },
    { value: "dark", label: "Dark" },
    { value: "accent", label: "Accent" },
  ],
};

const paddingField: PropField = {
  name: "paddingY",
  label: "Vertical padding",
  type: "select",
  options: [
    { value: "none", label: "None" },
    { value: "sm", label: "Small" },
    { value: "md", label: "Medium" },
    { value: "lg", label: "Large" },
    { value: "xl", label: "Extra large" },
  ],
};

const alignField: PropField = {
  name: "align",
  label: "Alignment",
  type: "select",
  options: [
    { value: "left", label: "Left" },
    { value: "center", label: "Centre" },
  ],
};

/**
 * Per-component responsive control.
 *
 * The blocks are already responsive by default - grids collapse, type and
 * padding scale - so what is actually missing is the editorial decision that a
 * given section does not belong on a phone at all. That is one field rather
 * than a desktop/tablet/mobile value for every property, which would triple
 * the properties panel for a much smaller gain.
 */
const visibilityField: PropField = {
  name: "visibility",
  label: "Show on",
  type: "select",
  options: [
    { value: "all", label: "All devices" },
    { value: "hideOnMobile", label: "Hide on mobile" },
    { value: "mobileOnly", label: "Mobile only" },
  ],
};

const styleFields: PropField[] = [
  backgroundField,
  paddingField,
  alignField,
  visibilityField,
];

const styleDefaults = {
  background: "white",
  paddingY: "lg",
  align: "left",
  visibility: "all",
} as const;

// ---------------------------------------------------------------------------
// The component library
// ---------------------------------------------------------------------------

export const BLOCK_DEFINITIONS: ComponentDefinition[] = [
  {
    type: "hero",
    label: "Hero",
    description: "Large opening section with a headline and a call to action.",
    fields: [
      { name: "heading", label: "Heading", type: "text" },
      { name: "description", label: "Description", type: "textarea" },
      { name: "buttonText", label: "Button text", type: "text" },
      { name: "buttonUrl", label: "Button link", type: "url" },
      ...styleFields,
    ],
    defaults: {
      heading: "A headline that explains what you do",
      description:
        "One or two sentences describing the value you offer visitors.",
      buttonText: "Get started",
      buttonUrl: "/contact",
      background: "neutral",
      paddingY: "xl",
      align: "center",
      visibility: "all",
    },
  },

  {
    type: "heading",
    label: "Heading",
    description: "A standalone section title.",
    fields: [
      { name: "text", label: "Text", type: "text" },
      {
        name: "level",
        label: "Level",
        type: "select",
        options: [
          { value: "h2", label: "Heading 2" },
          { value: "h3", label: "Heading 3" },
        ],
      },
      ...styleFields,
    ],
    defaults: { text: "Section heading", level: "h2", ...styleDefaults, paddingY: "md" },
  },

  {
    type: "text",
    label: "Text",
    description: "A paragraph of body copy.",
    fields: [
      { name: "content", label: "Content", type: "textarea" },
      ...styleFields,
    ],
    defaults: {
      content:
        "Write your paragraph here. Blank lines start a new paragraph.",
      ...styleDefaults,
      paddingY: "md",
    },
  },

  {
    type: "button",
    label: "Button",
    description: "A single call-to-action button.",
    fields: [
      { name: "text", label: "Button text", type: "text" },
      { name: "url", label: "Link", type: "url" },
      {
        name: "variant",
        label: "Style",
        type: "select",
        options: [
          { value: "primary", label: "Primary" },
          { value: "secondary", label: "Secondary" },
        ],
      },
      ...styleFields,
    ],
    defaults: {
      text: "Contact us",
      url: "/contact",
      variant: "primary",
      ...styleDefaults,
      paddingY: "md",
    },
  },

  {
    type: "image",
    label: "Image",
    description: "A picture with optional caption.",
    fields: [
      { name: "src", label: "Image", type: "image" },
      { name: "alt", label: "Alt text", type: "text" },
      { name: "caption", label: "Caption", type: "text" },
      {
        name: "width",
        label: "Width",
        type: "select",
        options: [
          { value: "narrow", label: "Narrow" },
          { value: "wide", label: "Wide" },
          { value: "full", label: "Full width" },
        ],
      },
      ...styleFields,
    ],
    defaults: {
      src: "",
      alt: "",
      caption: "",
      width: "wide",
      ...styleDefaults,
      align: "center",
      paddingY: "md",
    },
  },

  {
    type: "features",
    label: "Feature cards",
    description: "A grid of features or services.",
    fields: [
      { name: "title", label: "Title", type: "text" },
      { name: "description", label: "Description", type: "textarea" },
      {
        name: "columns",
        label: "Columns",
        type: "select",
        options: [
          { value: "2", label: "2" },
          { value: "3", label: "3" },
          { value: "4", label: "4" },
        ],
      },
      {
        name: "items",
        label: "Cards",
        type: "items",
        itemLabel: "Card",
        max: 12,
        fields: [
          { name: "title", label: "Title", type: "text" },
          { name: "description", label: "Description", type: "textarea" },
        ],
      },
      ...styleFields,
    ],
    defaults: {
      title: "What we do",
      description: "",
      columns: "3",
      items: [
        { title: "First feature", description: "Describe the feature here." },
        { title: "Second feature", description: "Describe the feature here." },
        { title: "Third feature", description: "Describe the feature here." },
      ],
      ...styleDefaults,
      align: "center",
    },
  },

  {
    type: "stats",
    label: "Statistics",
    description: "A row of headline numbers.",
    fields: [
      { name: "title", label: "Title", type: "text" },
      {
        name: "items",
        label: "Statistics",
        type: "items",
        itemLabel: "Statistic",
        max: 8,
        fields: [
          { name: "value", label: "Value", type: "text" },
          { name: "label", label: "Label", type: "text" },
        ],
      },
      ...styleFields,
    ],
    defaults: {
      title: "",
      items: [
        { value: "99%", label: "On-time delivery" },
        { value: "24/7", label: "Support" },
        { value: "150+", label: "Customers" },
      ],
      ...styleDefaults,
      background: "dark",
      align: "center",
    },
  },

  {
    type: "testimonials",
    label: "Testimonials",
    description: "Quotes from customers.",
    fields: [
      { name: "title", label: "Title", type: "text" },
      {
        name: "items",
        label: "Quotes",
        type: "items",
        itemLabel: "Quote",
        max: 8,
        fields: [
          { name: "quote", label: "Quote", type: "textarea" },
          { name: "author", label: "Author", type: "text" },
          { name: "role", label: "Role", type: "text" },
        ],
      },
      ...styleFields,
    ],
    defaults: {
      title: "What our customers say",
      items: [
        {
          quote: "This changed how our team works.",
          author: "Customer name",
          role: "Job title, Company",
        },
      ],
      ...styleDefaults,
      background: "neutral",
      align: "center",
    },
  },

  {
    type: "cta",
    label: "Call to action",
    description: "A closing prompt with a button.",
    fields: [
      { name: "heading", label: "Heading", type: "text" },
      { name: "description", label: "Description", type: "textarea" },
      { name: "buttonText", label: "Button text", type: "text" },
      { name: "buttonUrl", label: "Button link", type: "url" },
      ...styleFields,
    ],
    defaults: {
      heading: "Ready to get started?",
      description: "Tell us what you need and we will get back to you.",
      buttonText: "Contact us",
      buttonUrl: "/contact",
      background: "accent",
      paddingY: "lg",
      align: "center",
      visibility: "all",
    },
  },
];

/** Fast lookup by type, built once at module load. */
export const DEFINITIONS_BY_TYPE: Record<string, ComponentDefinition> =
  Object.fromEntries(BLOCK_DEFINITIONS.map((d) => [d.type, d]));

export function getDefinition(type: string): ComponentDefinition | undefined {
  return DEFINITIONS_BY_TYPE[type];
}

/** Every valid component type - used to validate AI output and stored pages. */
export const COMPONENT_TYPES: string[] = BLOCK_DEFINITIONS.map((d) => d.type);
