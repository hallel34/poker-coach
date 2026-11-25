// Runs once, before the first render: rewrites every money amount in the
// content to the user's stake level (see stakes.ts). At the ₪50 level the
// transform is the identity, so nothing changes.
import { applyMoneyDeep, FACTOR } from './stakes'
import { SCENARIOS, IDEAS } from './scenarios'
import { ALL_HANDS } from './hands'
import { DAYS, GLOSSARY, NUMBER_QUIZ, POT_ODDS_QUIZ, FLOP_SCENARIOS, TABLE_SCENARIOS, EXAM, GOLDEN_RULES, CHECKLIST } from './data'
import { TERMS } from './terms'
import { LEAK_SUMMARY, LEAK_TAKEAWAY } from './coach'
import { SPOT_RULES } from './rules'

if (FACTOR !== 1) {
  for (const content of [SCENARIOS, IDEAS, ALL_HANDS, DAYS, GLOSSARY, NUMBER_QUIZ, POT_ODDS_QUIZ, FLOP_SCENARIOS, TABLE_SCENARIOS, EXAM, GOLDEN_RULES, CHECKLIST, TERMS, LEAK_SUMMARY, LEAK_TAKEAWAY, SPOT_RULES]) {
    applyMoneyDeep(content)
  }
}
