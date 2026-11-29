# Rules engine

This is the part judges can verify. It must be boring, pure and exhaustively tested.
Location: `src/domain/rules.ts`, `src/domain/facts.ts`, `src/domain/requiredFacts.ts`.

## Principles

- Pure functions. Same input, same output. No dates, randomness, I/O or globals.
- Only **confirmed** facts count. `heard` and `missing` facts are both "not known" to the engine.
- A scheme passes only if **every** rule passes (AND). No OR, no nesting, no weights in v1.
- The engine returns data. It never produces a sentence.

## Evaluating one rule

```
evaluateRule(rule, facts) -> RuleOutcome
  d = deriveFact(facts, rule.condition.fact)
  if d.state === 'missing'            -> 'unknown'
  else compare(d.value, rule.condition.op, rule.condition.value)
         true  -> 'pass'
         false -> 'fail'
```

`compare` semantics (strict, no coercion):

| op | meaning |
|---|---|
| `eq` | `===` |
| `neq` | `!==` |
| `gt` / `gte` / `lt` / `lte` | numeric comparison; throws `RuleTypeError` if either side is not a number |

A type mismatch between the fact and the condition value is a **data bug**: zod rejects it at
load, and `compare` throws if it is ever reached. It never evaluates to `fail` silently.

## Evaluating one scheme — PRECEDENCE (fixed)

```
evaluateScheme(scheme, facts) -> SchemeResult
  ruleResults = scheme.rules.map(r => { ruleId: r.id, outcome: evaluateRule(r, facts) })
  if any outcome === 'fail'     -> DOES_NOT_QUALIFY
  else if any outcome === 'unknown' -> MAY_QUALIFY
  else                          -> QUALIFIES
```

1. **If any rule fails, the result is `DOES_NOT_QUALIFY`**, even if other facts are still
   missing. A known failed rule cannot be rescued by a missing fact.
2. Otherwise, **if any fact is missing, `MAY_QUALIFY`**.
3. Otherwise `QUALIFIES`.

Field rules:

- `failedRuleIds`: IDs of all rules with outcome `fail`, in rule order.
- `missingFacts`: derived fact keys of all `unknown` rules, de-duplicated, ordered by
  `CONFIRMATION_ORDER`. Empty unless the outcome is `MAY_QUALIFY`.
- Spoken output names the **first** failed rule only; the card lists all of them.
- For `MAY_QUALIFY`, spoken output names the **first** missing fact in `CONFIRMATION_ORDER`
  and asks for it (this triggers a confirmation question, see conversation-flow.md).

`evaluateAll(schemes, facts) -> SchemeResult[]` preserves the order of `schemes`.

## Confirmation order and required facts

```ts
export const CONFIRMATION_ORDER: FactKey[] =
  ['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard'];
```

`occupation` is never in the order (never asked, never used by a rule).

**Deciding facts** are the facts referenced by at least one rule of at least one active scheme.
`requiredFacts(schemes) -> FactKey[]` returns them in `CONFIRMATION_ORDER`.

Mapping from derived facts back to the facts that must be confirmed:

| Derived fact | Source fact to confirm |
|---|---|
| `age` | `age` |
| `maritalStatus` | `maritalStatus` |
| `landAcres` | `landAcres` |
| `monthlyIncome` | `monthlyIncome` |
| `rationCard` | `rationCard` |
| `hasChildUnder18` | `children` (count **and** ages) |

Consequence: with the three SAMPLE schemes, the questions asked are
`age, maritalStatus, children, monthlyIncome, rationCard`. **Land is not asked** because no
active rule uses it. (Adding a rule that uses land makes the app ask it automatically.)

## Exact derived-fact definitions

- `hasChildUnder18`: `known` only if `children.status === 'confirmed'` and
  `children.value.ages.length === children.value.count`; value is `ages.some(a => a < 18)`.
  `count === 0` → known, value `false`.
- All other derived facts: `known` iff the source fact is `confirmed`.

## Worked examples (also the test fixtures — see testing.md)

Facts (all confirmed): age 35, widowed, children 2 aged [10, 7], income 6000, rationCard true.

| Scheme | Rules | Result |
|---|---|---|
| widow_pension | R1 pass, R2 pass, R3 pass (6000 < 10000) | QUALIFIES |
| child_scholarship | R1 pass, R2 pass | QUALIFIES |
| ration_card | R1 fail (has a card), R2 pass | DOES_NOT_QUALIFY, failed `[R1]` |

Same, income not confirmed:

| Scheme | Result |
|---|---|
| widow_pension | R3 unknown → MAY_QUALIFY, missing `[monthlyIncome]` |
| child_scholarship | R2 unknown → MAY_QUALIFY, missing `[monthlyIncome]` |
| ration_card | R1 fail → DOES_NOT_QUALIFY (precedence rule 1) |

Same as the first, income 12000: widow_pension R3 fail → DOES_NOT_QUALIFY `[R3]`;
child_scholarship QUALIFIES (12000 < 20000).

## What must be tested (see testing.md for the full list)

- Every op, with boundary values (`age 18` with `gte 18` passes; `17` fails).
- Precedence: fail + unknown → DOES_NOT_QUALIFY.
- `heard` facts are treated as missing.
- `hasChildUnder18` with incomplete ages → unknown; with count 0 → false.
- Ordering of `failedRuleIds` and `missingFacts`.
- Purity: calling twice with the same input returns deep-equal output; input is not mutated.
