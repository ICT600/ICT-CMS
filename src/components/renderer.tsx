import { getBlockComponent } from "@/components/blocks/registry";
import { normalizeProps } from "@/lib/blocks/document";
import { getDefinition, type ComponentNode, type PageDocument } from "@/lib/blocks/schema";

/**
 * Turns a page document into React.
 *
 *   Page JSON  ->  PageRenderer  ->  React components  ->  HTML
 *
 * There is exactly one renderer, used by the editor canvas and by the public
 * site. That is deliberate: two renderers would eventually disagree, and the
 * preview would stop matching what visitors actually see.
 *
 * It renders no chrome of its own - no wrapper div, no spacing. Each block
 * brings its own <section>, so the output is the page and nothing else.
 */
export function PageRenderer({ document }: { document: PageDocument }) {
  return (
    <>
      {document.children.map((node) => (
        <NodeRenderer key={node.id} node={node} />
      ))}
    </>
  );
}

/**
 * Renders one component. Exported so the editor canvas can wrap each block in
 * its own selection frame while still drawing it through this same code path -
 * what you edit is exactly what the preview and public site will show.
 */
export function NodeRenderer({ node }: { node: ComponentNode }) {
  const definition = getDefinition(node.type);
  const Component = getBlockComponent(node.type);

  // A type we do not recognise renders as a visible placeholder rather than
  // vanishing. Silently dropping content is how pages mysteriously lose
  // sections; this way the problem is obvious.
  if (!definition || !Component) {
    return <UnknownBlock type={node.type} />;
  }

  return <>{Component(normalizeProps(definition, node.props))}</>;
}

function UnknownBlock({ type }: { type: string }) {
  return (
    <section className="bg-amber-50 py-8 text-center text-sm text-amber-900">
      <div className="mx-auto max-w-6xl px-6">
        Unknown component type{" "}
        <code className="font-mono font-semibold">{type}</code> — it was skipped.
      </div>
    </section>
  );
}
