import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Next <Link> without automatic prefetch. With the default `prefetch`, Next requests the RSC of every link that
 * enters the viewport (and on hover): in a list of 50+ cards that is hundreds of `?_rsc=` requests per
 * page, which hit Cloudflare's limit (error 1015: 200 requests / 10 s per IP).
 * `prefetch={false}` turns off viewport, hover and touch prefetching; navigation is still client-side (it
 * requests the RSC on click). Use it in long lists and the footer; the header menu keeps the normal <Link> (prefetch).
 */
export default function Link({
  prefetch = false,
  ...props
}: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
