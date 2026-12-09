/**
 * WCAG 2.4.11 (foco não tapado). O Chrome só faz scroll ao focar com Tab quando o elemento está
 * fora do ecrã (e aí respeita o scroll-padding do html). Se o elemento já está no ecrã mas por trás
 * do cabeçalho fixo, da barra «Candidatar» ou do aviso de cookies, não mexe — esse caso trata-se aqui.
 *
 * Devolve quantos px fazer scroll (positivo = descer a página) para o elemento ficar na zona livre
 * entre padTop e viewportH - padBottom; 0 se já se vê ou se está fora do ecrã (o browser trata).
 */
export function focusScrollDelta(
  top: number,
  bottom: number,
  viewportH: number,
  padTop: number,
  padBottom: number,
): number {
  if (bottom <= 0 || top >= viewportH) return 0;
  const freeBottom = viewportH - padBottom;
  if (bottom > freeBottom) {
    // Subir o elemento até sair de trás da barra, sem empurrar o topo para trás do cabeçalho.
    return Math.max(0, Math.min(bottom - freeBottom, top - padTop));
  }
  if (top < padTop) return top - padTop;
  return 0;
}
