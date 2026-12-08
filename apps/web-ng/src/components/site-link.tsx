import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * <Link> do Next sem prefetch automático. Com `prefetch` por defeito o Next pede o RSC de cada link que
 * entra no viewport (e ao passar o rato): numa lista com 50+ cartões são centenas de pedidos `?_rsc=` por
 * página, que bateram no limite da Cloudflare (erro 1015: 200 pedidos / 10 s por IP).
 * `prefetch={false}` desliga viewport, hover e touch; a navegação continua a ser client-side (pede o RSC
 * no clique). Usar nas listas longas e no rodapé; o menu do cabeçalho mantém o <Link> normal (prefetch).
 */
export default function Link({
  prefetch = false,
  ...props
}: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
