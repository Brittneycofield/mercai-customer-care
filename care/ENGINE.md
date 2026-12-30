# MercAI local triage and simulation

The support engine runs without a hosted language model or external inference API. Production and training both call `analyze` in `engine.mjs`. The caller must scope conversations, order facts and published articles to the authenticated customer and tenant. The engine does not authorize access, send messages or execute transactions.

## Routing

1. Normalize Unicode, infer English, French or Spanish from lexical cues, and honor explicit language preferences.
2. Apply ordered rules for 15 intents. For unfamiliar wording, compare character trigrams with a small labeled nearest-neighbor model fitted at module load. The similarity and separation gates allow the model to abstain. Unclear questions can then go to a person.
3. Check recent customer messages for repeated requests, short follow-ups and potential duplicates. Private notes are excluded from context. Review sentiment, indicators of account compromise, payment problems and human requests.
4. Return a suggested priority, reply, agent summary, flags and recommended next action. Replies use reviewed templates, verified shipping facts or a ranked excerpt of a published article in the same language. Agents must check the response before making commitments. Redaction is heuristic, so never enter card numbers, passwords or verification codes.

The classifier cannot verify fraud or customer identity. One label represents the primary concern. Ambiguous requests, negation, mixed languages, unusual spelling and unsupported languages can lead to errors. Evaluate the full conversation when reviewing flagged cases.

## Reproducing tests

From the directory containing the engine and its test file, run

```sh
node --test engine.test.mjs
node --input-type=module -e "import {runLab} from './engine.mjs'; console.table(runLab(10000,42).breakdown)"
```

Training lab generates independent synthetic fixtures using 15 issue labels, three languages, four base messages per label and language, nine opening styles and ten endings. A seeded permutation samples up to 10,000 of those 16,200 combinations per run. Some cases include simulated shipping data or prior messages. Reusing the seed reproduces predictions for a fixed engine version. Clock precision and processor load affect timings.

| Measure | Interpretation |
| --- | --- |
| Intent accuracy | Percentage of predictions matching the fixture’s primary issue |
| No handoff | Percentage with no escalation flag after the first response |
| Satisfaction proxy | Weighted checklist of intent (50%), language (20%), routing (20%) and frustration handling (10%) |
| 95th percentile | Local analysis latency at the 95th percentile, excluding network and persistence |

These development fixtures have been inspected during tuning. They do not establish performance on unseen requests. Measure actual resolution and customer satisfaction using verified ticket outcomes and customer feedback. Agent practice self-scores only describe the current session. Synthetic replies and practice scores stay separate from production reporting.
