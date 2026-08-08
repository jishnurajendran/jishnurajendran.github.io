import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { getCollection } from "astro:content";

// Preserves the legacy Jekyll feed's role: a full-content feed of the blog
// posts, newest first, at /rss.xml (same path the al-folio site served).
export async function GET(context: APIContext) {
  const posts = (await getCollection("posts")).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );

  return rss({
    title: "Jishnu Rajendran — Blog",
    description: "Notes on quantum computation, open quantum systems, and device theory.",
    site: context.site ?? "https://jishnurajendran.github.io",
    items: posts.map((post) => {
      const tags = Array.isArray(post.data.tags)
        ? post.data.tags
        : post.data.tags
          ? [post.data.tags]
          : [];
      return {
        title: post.data.title,
        description: post.data.description ?? "",
        pubDate: post.data.date,
        link: `/blog/${post.id}/`,
        categories: tags,
      };
    }),
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: `<language>en-gb</language><atom:link href="https://jishnurajendran.github.io/rss.xml" rel="self" type="application/rss+xml"/>`,
  });
}
