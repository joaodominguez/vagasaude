import assert from "node:assert/strict";
import { test } from "node:test";
import { advertPay } from "./advert-pay";

const job = (profession: string, salary: string | null) => ({ profession, salary });

test("most common band among monthly naira adverts of the same profession", () => {
  const jobs = [
    job("Pharmacy", "NGN 150,000-250,000 per month"),
    job("Pharmacy", "NGN 150,000-250,000 per month"),
    job("Pharmacy", "NGN 150,000-250,000 per month"),
    job("Pharmacy", "NGN 250,000-400,000 per month"),
    job("Pharmacy", "NGN 70,000-150,000 per month"),
    job("Pharmacy", "NGN 250,000-400,000 per month"),
    job("Doctors", "NGN 400,000-600,000 per month"),
  ];
  const pay = advertPay("Pharmacy", jobs);
  assert.ok(pay);
  assert.equal(pay.adverts, 6);
  assert.deepEqual(pay.common, { low: 150_000, high: 250_000, count: 3 });
  assert.equal(pay.median, 200_000);
});

test("fewer than 6 adverts with salary: nothing", () => {
  const jobs = [
    job("Doctors", "NGN 400,000-600,000 per month"),
    job("Doctors", "NGN 400,000-600,000 per month"),
    job("Doctors", null),
    job("Doctors", "Competitive"),
  ];
  assert.equal(advertPay("Doctors", jobs), null);
});

test("ignores other currencies, yearly figures and the Other profession", () => {
  const jobs = [
    job("Nursing", "USD 100-150 per month"),
    job("Nursing", "NGN 3,000,000 per annum"),
    job("Nursing", "NGN 150,000-250,000 per month"),
    job("Nursing", "NGN 150,000-250,000 per month"),
    job("Nursing", "NGN 150,000-250,000 per month"),
    job("Nursing", "NGN 150,000-250,000 per month"),
  ];
  assert.equal(advertPay("Nursing", jobs), null);
  assert.equal(advertPay("Other", [...jobs, ...jobs]), null);
});

test("tie: the lower band wins", () => {
  const jobs = [
    job("Dentistry", "NGN 250,000-400,000 per month"),
    job("Dentistry", "NGN 250,000-400,000 per month"),
    job("Dentistry", "NGN 150,000-250,000 per month"),
    job("Dentistry", "NGN 150,000-250,000 per month"),
    job("Dentistry", "NGN 400,000-600,000 per month"),
    job("Dentistry", "NGN 600,000-800,000 per month"),
  ];
  const pay = advertPay("Dentistry", jobs);
  assert.ok(pay);
  assert.equal(pay.common?.low, 150_000);
});

test("a band quoted by under a third of the adverts is not shown", () => {
  const bands = ["70,000-150,000", "70,000-150,000", "150,000-250,000", "250,000-400,000", "400,000-600,000", "600,000-800,000", "800,000-1,000,000"];
  const pay = advertPay("Optometry", bands.map((b) => job("Optometry", `NGN ${b} per month`)));
  assert.ok(pay);
  assert.equal(pay.common, null);
  assert.equal(pay.median, 325_000);
});
