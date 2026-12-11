/**
 * Shared SEO constants.
 *
 * The root layout defines the default Open Graph image, but a page-level
 * `openGraph` object replaces the root object instead of deep-merging it.
 * Pages that set their own OG title/description must include the image too.
 */
export const OG_IMAGE = {
  url: "https://www.protocolbanks.com/og-image.png",
  width: 1200,
  height: 630,
  alt: "Protocol Bank - the control plane for agent commerce.",
}
