import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as T from "../modules/checkout/domain/totals";
import * as C from "../modules/catalog/domain/money";
import * as M from "./money";

const dec = (s: string) => ({ toString: () => s });
const inputs: Array<[string, unknown]> = [
  ["s:199", "199"],
  ["s:199.5", "199.5"],
  ["s:199.50", "199.50"],
  ["s:0.01", "0.01"],
  ["s:-12.34", "-12.34"],
  ["s:0", "0"],
  ["s:-0", "-0"],
  ["s:-0.00", "-0.00"],
  ["s:1.239", "1.239"],
  ["s:1.230", "1.230"],
  ["s:1.2300", "1.2300"],
  ["s:1.2000", "1.2000"],
  ["s:empty", ""],
  ["s: 12.5 ", " 12.5 "],
  ["s:abc", "abc"],
  ["s:1e3", "1e3"],
  ["s:.5", ".5"],
  ["s:5.", "5."],
  ["s:+5", "+5"],
  ["s:big", "12345678901234.56"],
  ["s:huge", "99999999999999999.99"],
  ["n:19.99", 19.99],
  ["n:19.990000000000002", 19.990000000000002],
  ["n:0.1+0.2", 0.1 + 0.2],
  ["n:1234.5", 1234.5],
  ["n:0", 0],
  ["n:-0", -0],
  ["n:-5.5", -5.5],
  ["n:NaN", NaN],
  ["n:Inf", Infinity],
  ["n:1.005", 1.005],
  ["n:1.239", 1.239],
  ["n:1e21", 1e21],
  ["n:2.675", 2.675],
  ["d:1250.75", dec("1250.75")],
  ["d:5", dec("5")],
  ["d:1.234", dec("1.234")],
  ["d:-0.00", dec("-0.00")],
  ["d:bad", dec("x")],
  ["u:undefined", undefined],
  ["u:null", null],
];
const paisaInputs: Array<[string, number]> = [
  ["19950", 19950],
  ["0", 0],
  ["-0", -0],
  ["-5", -5],
  ["1", 1],
  ["99", 99],
  ["100", 100],
  ["-150", -150],
  ["1.5", 1.5],
  ["2.5", 2.5],
  ["NaN", NaN],
  ["Inf", Infinity],
  ["9e15", 9e15],
  ["MAXSAFE", Number.MAX_SAFE_INTEGER],
  ["1e12", 1e12],
  ["-1234567", -1234567],
];
function run(fn: () => unknown): unknown {
  try {
    const v = fn();
    return Object.is(v, -0) ? "-0" : typeof v === "number" && !Number.isFinite(v) ? String(v) : v;
  } catch (e) {
    return { error: (e as Error).name + ":" + (e as Error).message.replace(/-?\d[\d.e+]*/g, "N").slice(0, 60) };
  }
}
const out: Record<string, Record<string, unknown>> = {};
const add = (name: string, rows: Array<[string, unknown]>, fn: (x: never) => unknown) => {
  out[name] = {};
  for (const [label, v] of rows) out[name][label] = run(() => fn(v as never));
};
add("totals.toPaisa", inputs, (x) => T.toPaisa(x as never));
add("catalog.toPaisa", inputs, (x) => C.toPaisa(x as never));
add("common.toPaisa", inputs, (x) => M.toPaisa(x as never));
add("catalog.toPaisaOrNull", inputs, (x) => C.toPaisaOrNull(x as never));
add(
  "takaToPaisa",
  [
    ["19.99", 19.99],
    ["0.1+0.2", 0.1 + 0.2],
    ["1234.5", 1234.5],
    ["0", 0],
    ["-2.5", -2.5],
    ["1.005", 1.005],
    ["NaN", NaN],
  ],
  (x) => C.takaToPaisa(x as never),
);
add("totals.paisaToTaka", paisaInputs, (x) => T.paisaToTaka(x as never));
add("catalog.paisaToTaka", paisaInputs, (x) => C.paisaToTaka(x as never));
add("common.toTaka", paisaInputs, (x) => M.toTaka(x as never));
add("totals.paisaToDecimalString", paisaInputs, (x) => T.paisaToDecimalString(x as never));
add("catalog.paisaToDecimalString", paisaInputs, (x) => C.paisaToDecimalString(x as never));
add("common.toDecimalString", paisaInputs, (x) => M.toDecimalString(x as never));
add(
  "catalog.paisaToTakaOrNull",
  [
    ["null", null as never],
    ["undefined", undefined as never],
    ["150", 150],
    ["1.5", 1.5],
  ] as never,
  (x) => C.paisaToTakaOrNull(x as never),
);
const pct: Array<[string, [number, number]]> = [
  ["1999,1000", [1999, 1000]],
  ["5,1000", [5, 1000]],
  ["10000,750", [10000, 750]],
  ["-5,1000", [-5, 1000]],
  ["333,3333", [333, 3333]],
  ["0,500", [0, 500]],
  ["1,-1", [1, -1]],
  ["1,1.5", [1, 1.5]],
];
add("totals.percentOf(bps)", pct as never, (x: [number, number]) => T.percentOf(x[0], x[1]));
const pct2: Array<[string, [number, string | number]]> = [
  ["1999,10", [1999, 10]],
  ["5,10", [5, 10]],
  ["10000,7.5", [10000, 7.5]],
  ["-5,10", [-5, 10]],
  ["333,33.33", [333, 33.33]],
  ["1,12.34567", [1, "12.34567"]],
  ["1,abc", [1, "abc"]],
];
add("common.percentOf(percent)", pct2 as never, (x: [number, string | number]) => M.percentOf(x[0], x[1]));
add(
  "totals.lineTotalPaisa",
  [
    ["ok", { unitPricePaisa: 1999, quantity: 3 }],
    ["q0", { unitPricePaisa: 1999, quantity: 0 }],
    ["neg", { unitPricePaisa: -1, quantity: 1 }],
    ["frac", { unitPricePaisa: 1.5, quantity: 1 }],
    ["qfrac", { unitPricePaisa: 100, quantity: 1.5 }],
  ] as never,
  (x) => T.lineTotalPaisa(x as never),
);
add(
  "totals.computeTotals",
  [
    [
      "plain",
      { lines: [{ unitPricePaisa: 1999, quantity: 3 }], discountPaisa: 500, shippingPaisa: 6000, taxRateBps: 0, taxInclusive: false },
    ],
    [
      "taxExcl",
      {
        lines: [
          { unitPricePaisa: 1999, quantity: 3 },
          { unitPricePaisa: 50000, quantity: 1 },
        ],
        discountPaisa: 500,
        shippingPaisa: 6000,
        taxRateBps: 750,
        taxInclusive: false,
      },
    ],
    [
      "taxIncl",
      { lines: [{ unitPricePaisa: 1999, quantity: 3 }], discountPaisa: 0, shippingPaisa: 0, taxRateBps: 750, taxInclusive: true },
    ],
    [
      "discountCap",
      { lines: [{ unitPricePaisa: 100, quantity: 1 }], discountPaisa: 99999, shippingPaisa: 0, taxRateBps: 0, taxInclusive: false },
    ],
    [
      "negDiscount",
      { lines: [{ unitPricePaisa: 100, quantity: 1 }], discountPaisa: -50, shippingPaisa: 0, taxRateBps: 0, taxInclusive: false },
    ],
    ["negShip", { lines: [{ unitPricePaisa: 100, quantity: 1 }], discountPaisa: 0, shippingPaisa: -1, taxRateBps: 0, taxInclusive: false }],
  ] as never,
  (x) => T.computeTotals(x as never),
);
const shared: Array<[string, () => unknown]> = [
  ["add", () => M.addPaisa(100, 250, -50)],
  ["sub", () => M.subtractPaisa(100, 250)],
  ["mul", () => M.multiplyPaisa(1999, 3)],
  ["mulBad", () => M.multiplyPaisa(1999, 1.5)],
  ["min", () => M.minPaisa(5, 3, 9)],
  ["max", () => M.maxPaisa(5, 3, 9)],
  ["clamp", () => M.clampPaisa(150, 100)],
  ["clampNeg", () => M.clampPaisa(-5, 100)],
  ["alloc", () => M.allocatePaisa(100, [1, 1, 1])],
  ["allocZero", () => M.allocatePaisa(100, [0, 0])],
  ["allocNeg", () => M.allocatePaisa(-100, [3, 1])],
  ["takaJson", () => M.takaJson("12.5")],
];
out["common.misc"] = {};
for (const [l, f] of shared) out["common.misc"][l] = run(f);

/**
 * Characterisation test (written BEFORE the three money helpers were merged into common/money.ts): pins the exact outputs
 * (values and error type/message shape) of checkout/domain/totals, catalog/domain/money and common/money for valid, edge and
 * invalid input. The golden file was generated from the pre-merge implementations. If this fails after a change, an output
 * changed: that is a money regression unless the golden file is updated on purpose with a reviewed reason.
 */
describe("money helpers: characterisation (outputs must not change)", () => {
  const golden = JSON.parse(readFileSync(join(__dirname, "money.characterisation.golden.json"), "utf8")) as Record<
    string,
    Record<string, unknown>
  >;
  const normalised = JSON.parse(JSON.stringify(out)) as Record<string, Record<string, unknown>>;
  it("covers every golden group", () => {
    expect(Object.keys(normalised).sort()).toEqual(Object.keys(golden).sort());
  });
  for (const group of Object.keys(golden)) {
    it(group, () => {
      expect(normalised[group]).toEqual(golden[group]);
    });
  }
});
