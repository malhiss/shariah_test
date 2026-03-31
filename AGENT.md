# Shariah Screening Project Guidance

## Current Scope
- This repository currently implements the Shariah screening core V1 as a stateless Next.js API.
- The primary entrypoint is the screening route that evaluates one ticker for one `reportDate`.
- Do not add persistence, Clerk auth, or MongoDB workflows inside the core screening path unless explicitly requested.

## Screening Order
1. Fetch company profile, statements, transcript metadata/transcript text, and latest holder analytics from FMP.
2. Auto-fail when FMP `sector` matches a forbidden sector.
3. Auto-fail when `securityType` matches a forbidden security type.
4. If `securityType` is unavailable, skip the security-type rule instead of failing closed.
5. Compute denominator as `max(marketCap, totalAssets)`.
6. Return `manual_review_required` if denominator is missing/invalid or if `revenue` is missing/invalid.
7. Fail when `debt / denominator > 33%`.
8. Fail when `(cashAndShortTermInvestments + longTermInvestments) / denominator > 33%`.
9. Compute `financial_npin_ratio = (interestIncome + nonOperatingIncomeExcludingInterest) / revenue`.
10. Fail when `financial_npin_ratio >= 5%`.
11. Mark `compliant_with_purification` when financial NPIN is positive but below `5%`.
12. If transcript text exists, use transcript analysis to detect strong indicators of haram exposure.
13. Only when strong indicators exist, run targeted research to estimate additional NPIN exposure.
14. Fail when `estimated_npin_ratio >= 5%`.
15. Mark `compliant_with_purification` when estimated NPIN is positive but below `5%`.
16. Return `manual_review_required` when strong transcript indicators exist but the research estimation step cannot be completed.

## Status Taxonomy
- `non_compliant`
- `compliant`
- `compliant_with_purification`
- `manual_review_required`

## Thresholds
- Debt ratio threshold: `33%`
- Cash plus long-term investments ratio threshold: `33%`
- NPIN threshold: `5%`

## Rule Sources
- Forbidden classification matching uses FMP `sector`, not `industry`.
- Forbidden security-type matching uses holder analytics `typeOfSecurity` from FMP when available.
- Normalize casing and whitespace before matching, but preserve original FMP values in outputs.

## FMP Endpoint Contract
- `/profile`
- `/income-statement`
- `/balance-sheet-statement`
- `/earning-call-transcript-dates`
- `/earning-call-transcript`
- `/institutional-ownership/extract-analytics/holder`

## Key Field Mapping
- `marketCap`: `profile.marketCap` or `profile.mktCap`
- `sector`: `profile.sector`
- `industry`: `profile.industry`
- `securityType`: latest holder analytics `typeOfSecurity`
- `totalAssets`: `balance.totalAssets`
- `totalDebt`: `balance.totalDebt`
- `cashAndShortTermInvestments`: `balance.cashAndShortTermInvestments` fallback `balance.cashAndCashEquivalents`
- `longTermInvestments`: `balance.longTermInvestments`
- `revenue`: `income.revenue`
- `interestIncome`: `income.interestIncome` fallback `income.interestIncomeNonOperating`
- `nonOperatingIncomeExcludingInterest`: `income.nonOperatingIncomeExcludingInterest` fallback `income.otherNonOperatingIncome`
- `transcriptText`: `transcript.content` fallback `transcript.transcript`

## Edge-Case Defaults
- Missing transcript is not a failure by itself.
- Missing `interestIncome` or `nonOperatingIncomeExcludingInterest` may be treated as `0` if the rest of the payload is usable.
- If targeted research is unavailable after strong transcript indicators, prefer `manual_review_required` over silently passing.
- Keep the screening engine deterministic; AI/research layers should feed structured inputs into the final decision rather than free-form verdicts.
