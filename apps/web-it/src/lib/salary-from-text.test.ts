/**
 * Retribuzione dal testo dell'annuncio (D21). Correre: npx -y tsx@4.19.2 --test src/lib/salary-from-text.test.ts
 * Casi presi da annunci reali di offertesanita.it (09/12/2026).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { salaryFromText } from "./salary-from-text";
import { parseAnnouncedSalary } from "./seo";

test("intervalli annui nei formati più comuni", () => {
  assert.equal(salaryFromText("Retribuzione annua: 24000€ - 30000€\n\nesperienza"), "24.000 € – 30.000 €/anno");
  assert.equal(salaryFromText("- Range RAL: €33.000,00-37.000,00"), "33.000 € – 37.000 € lordi/anno");
  assert.equal(salaryFromText("Range RAL € 22-23 k su 13 mensilità"), "22.000 € – 23.000 € lordi/anno");
  assert.equal(salaryFromText("CCNL AIOP RSA; RAL 29-30K."), "29.000 € – 30.000 € lordi/anno");
  assert.equal(salaryFromText("livello D- ral tra i 25k e i 28k"), "25.000 € – 28.000 € lordi/anno");
  assert.equal(salaryFromText("CCNL CIMOP., RAL compresa tra € 45.162,00 e € 48.243,00."), "45.162 € – 48.243 € lordi/anno");
  assert.equal(salaryFromText("Si offre: RAL € 22.000/23.000 CCNL Coop Sociali"), "22.000 € – 23.000 € lordi/anno");
});

test("importi singoli, mensili e orari", () => {
  assert.equal(salaryFromText("CCNL Uneba, livello 3S, Ral 23.656 euro), welfare"), "23.656 € lordi/anno");
  assert.equal(salaryFromText("RAL: 24k"), "24.000 € lordi/anno");
  assert.equal(salaryFromText("- Retribuzione iniziale: a partire da €23,889.18 lordi annui"), "23.889,18 € lordi/anno");
  assert.equal(salaryFromText("- Trattamento economico (importo lordo): Euro 30.000,00 (su base annua)"), "30.000 € lordi/anno");
  assert.equal(salaryFromText("❖ Stipendio lordo mensile: 1900€ + maggiorazioni"), "1.900 € lordi al mese");
  assert.equal(salaryFromText("- Retribuzione: da 1.700 a 1.900 € al mese"), "1.700 € – 1.900 € al mese");
  assert.equal(salaryFromText("libera professione con compenso di 18€ all'ora."), "18 € all'ora");
  assert.equal(salaryFromText("Retribuzione oraria: 9 - 13€\n"), "9 € – 13 € all'ora");
});

test("niente dato quando non è la retribuzione o l'unità non è scritta", () => {
  // Unità sbagliata nella fonte (8–10 € «annui»): fuori intervallo, scartato.
  assert.equal(salaryFromText("Retribuzione annua: 8€ - 10€\n"), null);
  // Senza unità: 9.800 € per un contratto di 10 mesi non è né mese né anno.
  assert.equal(salaryFromText("RETRIBUZIONE:\n9.800 Euro lordi\n"), null);
  assert.equal(salaryFromText("retribuzione base da €27.078 lordi. A questo importo si aggiungono"), null);
  // Variabile, indennità, bonus: non sono la retribuzione.
  assert.equal(salaryFromText("- compenso variabile €6.500,00 annui"), null);
  assert.equal(salaryFromText("Prevista indennità aggiuntiva di € 200 al mese"), null);
  assert.equal(salaryFromText("Retribuzione: premio di produzione fino a 2.000 € annui"), null);
  // Anni, livelli e ore non sono importi.
  assert.equal(salaryFromText("Trattamento economico previsto dal CCNL 2019-2021, livello 4, 38 ore"), null);
  // Intervallo troppo largo (1.000–3.000 €/mese): scartato.
  assert.equal(salaryFromText("Retribuzione: da 1.000 a 3.000 €/mese"), null);
  assert.equal(salaryFromText(""), null);
  assert.equal(salaryFromText(null), null);
});

test("quello che segue «+» è un extra, non fa parte della retribuzione", () => {
  assert.equal(salaryFromText("- RAL 25.400 € + indennità + welfare + bonus produzione)."), "25.400 € lordi/anno");
});

test("il testo prodotto si legge come il campo salary (card, pagina, JSON-LD)", () => {
  assert.deepEqual(parseAnnouncedSalary("24.000 € – 30.000 € lordi/anno"), {
    currency: "EUR",
    unitText: "YEAR",
    minValue: 24000,
    maxValue: 30000,
  });
  assert.deepEqual(parseAnnouncedSalary("1.900 € lordi al mese"), { currency: "EUR", unitText: "MONTH", value: 1900 });
  assert.deepEqual(parseAnnouncedSalary("18 € all'ora"), { currency: "EUR", unitText: "HOUR", value: 18 });
});
