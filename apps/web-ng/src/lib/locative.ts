/** Locative phrases for states: "in Lagos State", "in the Federal Capital Territory (Abuja)". */
export function inState(place: string) {
  if (place === "Federal Capital Territory") return "in the Federal Capital Territory (Abuja)";
  if (place === "Nigeria") return "in Nigeria";
  return `in ${place} State`;
}

/** Short label for chips and cards: "Federal Capital Territory" -> "FCT (Abuja)". */
export function stateShort(place: string) {
  return place === "Federal Capital Territory" ? "FCT (Abuja)" : place;
}
