/**
 * Foco não tapado (WCAG 2.4.11). Correr: npx --no-install tsx --test src/lib/focus-visibility.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { focusScrollDelta } from "./focus-visibility";

// Telemóvel 844 px; cabeçalho 80 px; barra «Candidatar» + aviso de cookies = 302 px em baixo.
const H = 844, TOP = 80, BOTTOM = 302;

test("elemento na zona livre: não mexe", () => {
  assert.equal(focusScrollDelta(300, 340, H, TOP, BOTTOM), 0);
});

test("elemento por trás do aviso de cookies: sobe só o necessário", () => {
  // zona livre acaba em 542; o elemento acaba em 617 → descer a página 75 px
  assert.equal(focusScrollDelta(579, 617, H, TOP, BOTTOM), 75);
});

test("elemento alto: não empurra o topo para trás do cabeçalho", () => {
  assert.equal(focusScrollDelta(100, 700, H, TOP, BOTTOM), 20);
});

test("elemento por trás do cabeçalho (Shift+Tab): sobe a página", () => {
  assert.equal(focusScrollDelta(20, 60, H, TOP, BOTTOM), -60);
});

test("fora do ecrã: o browser trata (com scroll-padding)", () => {
  assert.equal(focusScrollDelta(900, 940, H, TOP, BOTTOM), 0);
  assert.equal(focusScrollDelta(-80, -20, H, TOP, BOTTOM), 0);
});
