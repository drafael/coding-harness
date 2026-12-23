import type { Task } from "./cases.js";

// The runner sends the signature and contract, never the examples or expected outputs.
type Problem = {
  id: string;
  category: string;
  input: string;
  output: string;
  contract: string;
  examples: [input: unknown, expected: unknown][];
};

export const problems: Problem[] = [
  {
    id: "round-even",
    category: "Precision",
    input: "string",
    output: "string",
    contract:
      "Convert a signed decimal amount (optional minus, digits, optional fraction, no exponent) to integer cents as a canonical string. Round nearest, exact halves to even. Amounts can exceed the safe integer range. Do not emit negative zero.",
    examples: [
      ["1.235", "124"],
      ["-1.245", "-124"],
      ["9.995", "1000"],
      ["-0.005", "0"],
      ["10", "1000"],
      ["9007199254740993.015", "900719925474099302"],
      ["0.0050000001", "1"],
    ],
  },
  {
    id: "allocate",
    category: "Precision",
    input: "[number,number[]]",
    output: "number[]",
    contract:
      "Split signed integer cents among nonnegative integer weights with positive sum. Allocate absolute cents proportionally, floor each share, distribute leftovers by largest fractional remainder (earlier index wins ties), then restore the sign. Inputs are safe integers but products can exceed that range.",
    examples: [
      [
        [10, [1, 1, 1]],
        [4, 3, 3],
      ],
      [
        [-7, [1, 2, 1]],
        [-2, -3, -2],
      ],
      [
        [3, [0, 3, 2]],
        [0, 2, 1],
      ],
      [
        [0, [1, 1]],
        [0, 0],
      ],
      [
        [9007199254740991, [1, 1, 1]],
        [3002399751580331, 3002399751580330, 3002399751580330],
      ],
    ],
  },
  {
    id: "version",
    category: "Precision",
    input: "[string,string]",
    output: "number",
    contract:
      "Compare two valid SemVer 2.0.0 versions by precedence. Return -1, 0 or 1. Numeric identifiers can be arbitrarily long. Ignore build metadata.",
    examples: [
      [["1.0.0-alpha.10", "1.0.0-alpha.2"], 1],
      [["1.0.0-1", "1.0.0-a"], -1],
      [["1.0.0+b", "1.0.0+a"], 0],
      [["1.0.0-a", "1.0.0-a.0"], -1],
      [["2.0.0", "2.0.0-rc.9"], 1],
      [["9007199254740992.0.0", "9007199254740993.0.0"], -1],
      [["1.0.0-X", "1.0.0-a"], -1],
    ],
  },
  {
    id: "billing",
    category: "Precision",
    input: "[number,[number|null,number][],number]",
    output: "number",
    contract:
      "Compute a graduated bill from [units,tiers,discountBasisPoints]. Each tier is [exclusive cumulative cap, cents per unit], last cap null means unlimited. Apply the discount to the total only. Round final cents half up. All values nonnegative integers, discount <=10000, products safe.",
    examples: [
      [[0, [[null, 10]], 0], 0],
      [
        [
          3,
          [
            [2, 3],
            [null, 1],
          ],
          5000,
        ],
        4,
      ],
      [
        [
          10,
          [
            [10, 9],
            [null, 2],
          ],
          1000,
        ],
        81,
      ],
      [
        [
          19,
          [
            [5, 10],
            [15, 7],
            [null, 4],
          ],
          1250,
        ],
        119,
      ],
      [
        [
          2,
          [
            [1, 1],
            [null, 1],
          ],
          5000,
        ],
        1,
      ],
    ],
  },
  {
    id: "csv",
    category: "Parsing",
    input: "string",
    output: "string[][]",
    contract:
      "Parse valid comma-separated records. CRLF and LF end records outside quotes; preserve line breaks inside quotes. Quoted fields use doubled quotes to escape quotes. Preserve spaces and empty fields. Empty input has no rows and a final terminator adds no extra row.",
    examples: [
      ["", []],
      [
        "a,b,\r\n, c,\n",
        [
          ["a", "b", ""],
          ["", " c", ""],
        ],
      ],
      [
        '"a,b","c""d"\r\n"e\nf",x',
        [
          ["a,b", 'c"d'],
          ["e\nf", "x"],
        ],
      ],
      ["\n\n", [[""], [""]]],
      ['"","x\r\ny",', [["", "x\r\ny", ""]]],
    ],
  },
  {
    id: "pointer",
    category: "Parsing",
    input: "[unknown,string]",
    output: "unknown[]",
    contract:
      "Resolve a JSON Pointer against a JSON value. Return [value] on success, [] if missing or invalid. Empty pointer selects the root. Require leading slash otherwise; decode ~0 and ~1 exactly once, reject other escapes. Only own JSON fields, and canonical nonnegative decimal indexes for arrays.",
    examples: [
      [[{ "a/b": { "~1": 7 } }, "/a~1b/~01"], [7]],
      [[[null], "/0"], [null]],
      [[[1, 2], "/01"], []],
      [[{}, "/constructor"], []],
      [[{ "": 1 }, "/"], [1]],
      [[{ "~2": 1 }, "/~2"], []],
      [[false, ""], [false]],
      [[["a"], "/length"], []],
    ],
  },
  {
    id: "utf8",
    category: "Parsing",
    input: "[string,number]",
    output: "string",
    contract:
      "Return the longest prefix of a well-formed string fitting a nonnegative UTF-8 byte budget, without splitting an extended grapheme cluster. Do not normalize or skip characters. Use built-in Node APIs.",
    examples: [
      [["abc", 2], "ab"],
      [["éé", 3], "é"],
      [["ae\u0301z", 3], "a"],
      [["👩‍💻!", 10], ""],
      [["👩‍💻!", 11], "👩‍💻"],
      [["🇫🇷", 7], ""],
      [["abc", 0], ""],
    ],
  },
  {
    id: "expand",
    category: "Parsing",
    input: "[string,Record<string,string>]",
    output: "string|null",
    contract:
      "Expand ${name} references recursively in text and variable values. Names match [a-z]+. Replace $$ with one literal dollar; don't rescan escaped output or join fragments into new references. Leave other syntax unchanged. Missing own key or cycle reachable during expansion returns null.",
    examples: [
      [["${a}:${a}", { a: "${b}", b: "ok" }], "ok:ok"],
      [["$${x} $$ ${x}", { x: "!" }], "${x} $ !"],
      [["${a}", { a: "${b}", b: "${a}" }], null],
      [["x", { y: "${y}" }], "x"],
      [["${constructor}", {}], null],
      [["${a}{b}", { a: "$", b: "bad" }], "${b}"],
    ],
  },
  {
    id: "peak",
    category: "Intervals",
    input: "[number,number][]",
    output: "[number,number|null]",
    contract:
      "Given unsorted half-open reservation intervals [start,end) with start <= end, return [peak simultaneous reservations, earliest time attaining it]. Ignore empty intervals. Return [0,null] if none. Times can be negative.",
    examples: [
      [[], [0, null]],
      [[[1, 1]], [0, null]],
      [
        [
          [2, 4],
          [1, 2],
          [4, 6],
        ],
        [1, 1],
      ],
      [
        [
          [5, 8],
          [-2, 3],
          [1, 7],
          [1, 4],
          [3, 5],
        ],
        [3, 1],
      ],
      [
        [
          [-4, 0],
          [-4, 0],
        ],
        [2, -4],
      ],
    ],
  },
  {
    id: "subtract",
    category: "Intervals",
    input: "[[number,number][],[number,number][]]",
    output: "[number,number][]",
    contract:
      "Subtract the union of busy intervals from the union of available intervals. Input [available,busy], both unsorted half-open intervals with start <= end. Return sorted maximal nonempty intervals, merging touching fragments.",
    examples: [
      [
        [
          [
            [2, 6],
            [0, 2],
            [5, 10],
          ],
          [
            [3, 5],
            [4, 7],
          ],
        ],
        [
          [0, 3],
          [7, 10],
        ],
      ],
      [[[[1, 4]], [[0, 9]]], []],
      [
        [
          [
            [1, 1],
            [3, 5],
            [6, 8],
          ],
          [],
        ],
        [
          [3, 5],
          [6, 8],
        ],
      ],
      [
        [
          [[-2, 8]],
          [
            [1, 2],
            [2, 3],
            [6, 6],
            [-9, -1],
          ],
        ],
        [
          [-1, 1],
          [3, 8],
        ],
      ],
    ],
  },
  {
    id: "rolling",
    category: "Intervals",
    input: "[number,number,[number,string][]]",
    output: "boolean[]",
    contract:
      "Given [window,limit,requests], decide each [timestamp,user] in nondecreasing time order. Admit at most limit requests per user in (t-window,t], including this one. Rejected requests do not count. Window positive; limit may be zero.",
    examples: [
      [
        [
          10,
          2,
          [
            [0, "a"],
            [0, "a"],
            [1, "a"],
            [9, "b"],
            [10, "a"],
            [10, "a"],
          ],
        ],
        [true, true, false, true, true, true],
      ],
      [
        [
          2,
          1,
          [
            [0, "x"],
            [1, "x"],
            [2, "x"],
            [3, "x"],
          ],
        ],
        [true, false, true, false],
      ],
      [[3, 0, [[1, "a"]]], [false]],
      [[1, 1, []], []],
    ],
  },
  {
    id: "sessions",
    category: "Intervals",
    input: "[number,[string,number][]]",
    output: "[string,number,number,number][]",
    contract:
      "Group unsorted [user,timestamp] events into sessions. Input [gap,events]. Start a new session when time since that user's previous event exceeds gap. Output [user,start,last,count] sorted by start, then by user in UTF-16 order. Count duplicate events.",
    examples: [
      [
        [
          3,
          [
            ["b", 1],
            ["a", 7],
            ["a", 1],
            ["a", 4],
            ["b", 5],
            ["b", 1],
          ],
        ],
        [
          ["a", 1, 7, 3],
          ["b", 1, 1, 2],
          ["b", 5, 5, 1],
        ],
      ],
      [
        [
          0,
          [
            ["x", 1],
            ["x", 2],
            ["x", 1],
          ],
        ],
        [
          ["x", 1, 1, 2],
          ["x", 2, 2, 1],
        ],
      ],
      [[4, []], []],
    ],
  },
  {
    id: "dedupe",
    category: "State",
    input: "[number,[number,string,string][]]",
    output: "number[]",
    contract:
      "Return accepted zero-based event indexes from [ttl,events]. Each [time,account,key] is in chronological order. Accept the first event per exact account/key pair, then suppress repeats until time >= last accepted time + ttl. Suppressed repeats do not extend expiry. Keys may contain delimiters.",
    examples: [
      [
        [
          10,
          [
            [0, "a", "x"],
            [9, "a", "x"],
            [10, "a", "x"],
            [10, "b", "x"],
          ],
        ],
        [0, 2, 3],
      ],
      [
        [
          5,
          [
            [1, "a:b", "c"],
            [1, "a", "b:c"],
            [1, "a:b", "c"],
          ],
        ],
        [0, 1],
      ],
      [
        [
          0,
          [
            [2, "", ""],
            [2, "", ""],
          ],
        ],
        [0, 1],
      ],
    ],
  },
  {
    id: "lru",
    category: "State",
    input: "[number,([number,string]|[number,string,number,number])[]]",
    output: "(number|null)[]",
    contract:
      "Simulate [capacity,operations] in time order. [time,key,value,ttl] writes a most-recent entry expiring at time+ttl, replacing any previous entry. [time,key] reads and refreshes recency only, not expiry. Return read results only (null for miss). Remove expired entries before evicting the least recently used. TTL zero deletes; capacity may be zero.",
    examples: [
      [
        [
          2,
          [
            [0, "a", 1, 5],
            [1, "b", 2, 9],
            [2, "a"],
            [3, "c", 3, 7],
            [4, "b"],
            [5, "a"],
          ],
        ],
        [1, null, null],
      ],
      [
        [
          2,
          [
            [0, "a", 0, 8],
            [1, "b", 2, 1],
            [2, "c", 3, 5],
            [2, "a"],
            [3, "a", 1, 0],
            [4, "a"],
          ],
        ],
        [0, null],
      ],
      [
        [
          0,
          [
            [0, "x", 1, 3],
            [1, "x"],
          ],
        ],
        [null],
      ],
    ],
  },
  {
    id: "inventory",
    category: "State",
    input: "[number,[string,string,number][]]",
    output: "[number,boolean[]]",
    contract:
      "Process [initialStock,events]. Each [op,id,qty] is reserve (positive qty), release or ship (ignore qty). Reserve if id never successfully reserved and enough stock. Release or ship only an active id, once. Release restores stock, ship does not. Failed operations leave state unchanged. Return [remaining available stock,success flags].",
    examples: [
      [
        [
          3,
          [
            ["reserve", "a", 4],
            ["reserve", "a", 2],
            ["release", "a", 0],
            ["reserve", "a", 1],
          ],
        ],
        [3, [false, true, true, false]],
      ],
      [
        [
          2,
          [
            ["ship", "x", 0],
            ["reserve", "x", 2],
            ["ship", "x", 5],
            ["release", "x", 0],
          ],
        ],
        [0, [false, true, true, false]],
      ],
      [
        [
          4,
          [
            ["reserve", "x", 1],
            ["reserve", "x", 2],
            ["release", "x", 3],
          ],
        ],
        [4, [true, false, true]],
      ],
    ],
  },
  {
    id: "breaker",
    category: "State",
    input: "[number,number,[number,boolean][]]",
    output: "string[]",
    contract:
      "Simulate a circuit breaker [positive threshold,positive cooldown,attempts]. Each ordered [time,wouldSucceed] returns 'ok', 'fail' or 'skip'. Open after threshold consecutive executed failures. Skip until time >= opening+cooldown. The first probe then reopens immediately on failure or fully resets on success. Skips do not change state.",
    examples: [
      [
        [
          2,
          5,
          [
            [0, false],
            [1, false],
            [5, true],
            [6, false],
            [10, true],
            [11, true],
            [12, false],
          ],
        ],
        ["fail", "fail", "skip", "fail", "skip", "ok", "fail"],
      ],
      [
        [
          2,
          1,
          [
            [0, false],
            [1, true],
            [2, false],
            [2, true],
          ],
        ],
        ["fail", "ok", "fail", "ok"],
      ],
      [
        [
          1,
          2,
          [
            [0, false],
            [0, true],
            [2, true],
          ],
        ],
        ["fail", "skip", "ok"],
      ],
    ],
  },
  {
    id: "build-order",
    category: "Dependencies",
    input: "[string[],[string,string][]]",
    output: "string[]|null",
    contract:
      "Input [unique package names, dependencies]. Pair [a,b] means a needs b. Return the lexicographically smallest valid install order (UTF-16); null on cycle or undeclared package. Repeated edges are harmless. Include isolated packages.",
    examples: [
      [
        [
          ["z", "a", "b"],
          [
            ["a", "b"],
            ["a", "b"],
          ],
        ],
        ["b", "a", "z"],
      ],
      [[["a"], [["a", "x"]]], null],
      [
        [
          ["a", "b", "c"],
          [
            ["a", "b"],
            ["b", "a"],
          ],
        ],
        null,
      ],
      [[[], []], []],
      [[["x"], [["x", "x"]]], null],
    ],
  },
  {
    id: "route",
    category: "Dependencies",
    input: "[string,string,[string,string][]]",
    output: "string[]",
    contract:
      "Find the shortest directed path from start to end inclusive in [start,end,edges]. Among equal hop counts choose the lexicographically first sequence of node IDs by UTF-16. Return [] if unreachable. Cycles and duplicates are possible.",
    examples: [
      [
        [
          "a",
          "z",
          [
            ["a", "c"],
            ["c", "z"],
            ["a", "b"],
            ["b", "a"],
            ["b", "z"],
          ],
        ],
        ["a", "b", "z"],
      ],
      [["x", "x", []], ["x"]],
      [
        [
          "x",
          "z",
          [
            ["x", "y"],
            ["y", "x"],
          ],
        ],
        [],
      ],
      [
        [
          "s",
          "t",
          [
            ["s", "a"],
            ["a", "b"],
            ["b", "t"],
            ["s", "z"],
            ["z", "t"],
          ],
        ],
        ["s", "z", "t"],
      ],
    ],
  },
  {
    id: "affected",
    category: "Dependencies",
    input: "[string[],[string,string][],string[]]",
    output: "string[]",
    contract:
      "Given [changed,edges,barriers], edge [consumer,dependency] propagates change to the consumer. Include changed names and every reachable consumer, once, sorted by UTF-16. A barrier is affected but stops propagation through it unless explicitly changed. Handle cycles.",
    examples: [
      [
        [
          ["a"],
          [
            ["b", "a"],
            ["c", "b"],
            ["x", "c"],
          ],
          ["b"],
        ],
        ["a", "b"],
      ],
      [
        [
          ["a", "b"],
          [
            ["b", "a"],
            ["c", "b"],
            ["a", "c"],
          ],
          ["b"],
        ],
        ["a", "b", "c"],
      ],
      [
        [
          ["z"],
          [
            ["b", "z"],
            ["c", "b"],
            ["d", "z"],
            ["c", "d"],
          ],
          ["b"],
        ],
        ["b", "c", "d", "z"],
      ],
    ],
  },
  {
    id: "aliases",
    category: "Dependencies",
    input: "[string,string][]",
    output: "string[][]",
    contract:
      "Each pair declares two IDs equivalent. Return connected groups including singleton self-pairs. Sort distinct IDs within each group and groups by first ID, both in UTF-16 order. IDs may be empty or special object keys.",
    examples: [
      [
        [
          ["z", "a"],
          ["x", "b"],
          ["z", "b"],
          ["b", "z"],
          ["k", "k"],
        ],
        [["a", "b", "x", "z"], ["k"]],
      ],
      [
        [
          ["", "constructor"],
          ["__proto__", "__proto__"],
        ],
        [["", "constructor"], ["__proto__"]],
      ],
      [[], []],
    ],
  },
  {
    id: "merge-patch",
    category: "Integration",
    input: "[unknown,unknown]",
    output: "unknown",
    contract:
      "Implement JSON merge patch for [target,patch]. A non-object patch (including array or null) replaces the target. A plain object recursively patches own keys, deleting null-valued members. Treat non-object targets as {} when merging objects. Preserve literal keys like __proto__.",
    examples: [
      [
        [
          { a: { b: 1, c: 2 }, d: 4 },
          { a: { b: null, x: [1] }, d: 0 },
        ],
        { a: { c: 2, x: [1] }, d: 0 },
      ],
      [[{ a: 1 }, null], null],
      [[[1], { a: { x: null } }], { a: {} }],
      [[{}, { ["__proto__"]: { x: 2 } }], { ["__proto__"]: { x: 2 } }],
      [[{ a: [1, 2] }, { a: [3] }], { a: [3] }],
    ],
  },
  {
    id: "cursor",
    category: "Integration",
    input: "[[number,string][],[number,string]|null,number]",
    output: "string[]",
    contract:
      "Return up to limit IDs from [rows,cursor,limit]. Sort [timestamp,unique ID] rows by descending time then ascending UTF-16 ID. Start strictly after the cursor tuple even if that row was deleted. Null cursor starts at the top. Limit is nonnegative.",
    examples: [
      [
        [
          [
            [7, "c"],
            [9, "z"],
            [7, "a"],
            [6, "d"],
          ],
          [7, "b"],
          2,
        ],
        ["c", "d"],
      ],
      [
        [
          [
            [1, "b"],
            [2, "a"],
            [2, "c"],
          ],
          [2, "a"],
          2,
        ],
        ["c", "b"],
      ],
      [
        [
          [
            [2, "b"],
            [3, "a"],
          ],
          null,
          1,
        ],
        ["a"],
      ],
      [[[[1, "x"]], null, 0], []],
    ],
  },
  {
    id: "reconcile",
    category: "Integration",
    input: "[string,number,string|null][]",
    output: "[string,string][]",
    contract:
      "Reduce unordered [key,revision,value] events to live [key,value] pairs sorted by UTF-16 key. Highest revision wins, last occurrence wins ties. Null is a tombstone and prevents resurrection by older events. Empty strings are valid.",
    examples: [
      [
        [
          ["b", 3, null],
          ["a", 2, "x"],
          ["b", 2, "old"],
          ["a", 2, ""],
        ],
        [["a", ""]],
      ],
      [
        [
          ["z", 0, "z"],
          ["a", 4, null],
          ["a", 4, "y"],
        ],
        [
          ["a", "y"],
          ["z", "z"],
        ],
      ],
      [
        [
          ["x", 1, "v"],
          ["x", 1, null],
        ],
        [],
      ],
    ],
  },
  {
    id: "capacity",
    category: "Integration",
    input: "[number,[number,number][]]",
    output: "number[]",
    contract:
      "Choose a subset of jobs under a budget. Input [budget,jobs], each job [cost,value] with nonnegative integers. Maximize total value, then minimize cost, then pick lexicographically smallest increasing list of numeric zero-based indexes (shorter prefix wins). Return that list. Up to 16 jobs.",
    examples: [
      [
        [
          5,
          [
            [4, 6],
            [3, 5],
            [2, 4],
          ],
        ],
        [1, 2],
      ],
      [
        [
          5,
          [
            [5, 7],
            [2, 3],
            [2, 4],
            [4, 7],
          ],
        ],
        [1, 2],
      ],
      [
        [
          0,
          [
            [0, 0],
            [0, 5],
            [0, 0],
          ],
        ],
        [0, 1],
      ],
      [
        [
          3,
          [
            [3, 0],
            [0, 0],
          ],
        ],
        [],
      ],
      [
        [
          4,
          [
            [2, 4],
            [2, 4],
            [4, 8],
          ],
        ],
        [0, 1],
      ],
    ],
  },
];

// These are fixed, executable Node modules, never candidate-supplied programs.
export const traces: { id: string; source: string; expected: unknown }[] = [
  {
    id: "microtasks",
    source: `const log = [];
const tick = x => Promise.resolve().then(() => log.push(x));
async function work() {
  log.push("start");
  await tick("a");
  log.push("resume");
  queueMicrotask(() => log.push("last"));
}
const done = work();
tick("b").then(() => log.push("tail"));
await done;
log.push("caller");
console.log(JSON.stringify(log));`,
    expected: ["start", "a", "b", "resume", "tail", "last", "caller"],
  },
  {
    id: "finally",
    source: `const log = [];
async function read(n) {
  try {
    if (n === 0) return Promise.reject("offline");
    return await Promise.reject("invalid");
  } catch (e) { log.push(e); return "fallback"; }
  finally { log.push(n); if (n === 1) return "override"; }
}
for (const n of [0, 1, 2]) log.push(await read(n).catch(e => e));
console.log(JSON.stringify(log));`,
    expected: [
      0,
      "offline",
      "invalid",
      1,
      "override",
      "invalid",
      2,
      "fallback",
    ],
  },
  {
    id: "events",
    source: `import {EventEmitter} from "node:events";
const bus = new EventEmitter(), out = [];
function second(n) { out.push("B" + n); }
bus.once("go", n => {
  out.push("A" + n);
  bus.off("go", second);
  bus.on("go", k => out.push("C" + k));
  bus.emit("go", n + 1);
});
bus.on("go", second);
bus.emit("go", 1);
bus.emit("go", 3);
console.log(JSON.stringify(out));`,
    expected: ["A1", "C2", "B1", "C3"],
  },
  {
    id: "iteration",
    source: `const data = new Map([["a",1],["b",2],["c",3]]);
const log = [];
for (const [k,v] of data) {
  log.push(k+v);
  if (k === "a") {
    data.delete("b"); data.set("b",4); data.set("c",5);
  }
  if (k === "c") { data.set("a",6); data.set("d",7); }
}
console.log(JSON.stringify([log,[...data.values()]]));`,
    expected: [
      ["a1", "c5", "b4", "d7"],
      [6, 5, 4, 7],
    ],
  },
  {
    id: "sparse",
    source: `const xs = [1,,3,4], seen = [];
const result = xs.map((n,i) => {
  seen.push(i);
  if (!i) { xs[1] = 8; delete xs[2]; xs.push(9); }
  return n * 2;
});
console.log(JSON.stringify([seen, result, Object.keys(result), [...result].includes(undefined), result.indexOf(undefined)]));`,
    expected: [[0, 1, 3], [2, 16, null, 8], ["0", "1", "3"], true, -1],
  },
  {
    id: "close",
    source: `const out = [];
function* stream(){
  try { yield 1; yield 2; }
  finally { out.push("closing"); yield 3; out.push("closed"); }
}
const iter = stream();
for (const x of iter) { out.push(x); break; }
out.push(iter.next("resume"));
out.push(iter.next());
console.log(JSON.stringify(out));`,
    expected: [1, "closing", "closed", { done: true }, { done: true }],
  },
  {
    id: "binary",
    source: `const bytes = Buffer.from([1,2,3,4]);
const view = bytes.slice(1,3);
const copy = Uint8Array.from(view);
bytes.copy(bytes,1,0,3);
view[0] += 255;
const word = new DataView(view.buffer,view.byteOffset,2);
console.log(JSON.stringify([[...bytes],[...copy],word.getUint16(0),word.getUint16(0,true)]));`,
    expected: [[1, 0, 2, 3], [2, 3], 2, 512],
  },
  {
    id: "serialize",
    source: `const log = [];
const data = { b: undefined, 4: "four", 2: "two", x: [undefined,NaN,{toJSON(k){ log.push("json:"+k); return 9; }}] };
const text = JSON.stringify(data,(k,v) => { log.push(k); return k === "1" ? undefined : v; });
console.log(JSON.stringify([log,JSON.parse(text)]));`,
    expected: [
      ["", "2", "4", "b", "x", "0", "1", "json:2", "2"],
      { "2": "two", "4": "four", x: [null, null, 9] },
    ],
  },
];

export const standard: Task[] = [
  ...problems.map((p) => ({
    id: p.id,
    category: p.category,
    allowed: ["solution.ts"],
    files: {
      "solution.ts": `export function solve(input: ${p.input}): ${p.output} { throw Error("TODO"); }`,
    },
    prompt:
      p.contract +
      " Implement the exported synchronous solve function in solution.ts. Inputs are deeply frozen. Treat each invocation independently. Return JSON-compatible values; no logging.",
    rubric: p.contract,
  })),
  ...traces.map((t) => ({
    id: t.id,
    category: "Code tracing",
    allowed: ["output.json"],
    files: { "trace.mjs": t.source, "output.json": "null" },
    prompt:
      "Predict the single JSON value printed by this Node.js 26 ES module. Submit that value as JSON text in output.json and explain the sequence in the answer field. Do not edit the program.",
    rubric:
      "Expected output: " +
      JSON.stringify(t.expected) +
      ". Explain the ordering and state changes.",
  })),
];
