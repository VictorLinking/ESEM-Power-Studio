# ESEMpower 0.12.0 · Experimental

See the separate 0.12.0 release audit. Earlier sections describe historical versions. Ordinal candidates now depend on the selected rules.

# ESEMpower 0.11.0 · Planning checks

The separate release audit covers target selection, feasibility and per-N diagnostics. Both R files are unchanged from 0.10.0. The historical continuous Bifactor smoke case fails admissibility.

# ESEMpower 0.10.0 · Scope of evidence

This build adds diagnostics and changes the engine hashes. The observations below are preserved as historical evidence. The 0.10.0 release audit is distributed separately. The ordinal invariance sensitivity and bifactor inference issues remain open. Use the new scripts in VALIDATION.md and keep failed attempts.

# ESEMpower 0.6.0 EN | Numerical robustness and validation workspace

**Research preview.** Automatic N remains disabled for ordinal ESEM, bifactor and invariance. Gaussian ordinal anchored second order still offers experimental screening. Do not infer adequate sample sizes from these pilots.

## Changes

- Validation opens preset designs in the existing four labs. It recomputes conditional recovery from individual storage, reports invalid and unknown attempts, and compares matching native results by attempt. Maximum differences identify an attempt and parameter. Audit JSON includes design and environment metadata. CSV contains browser summaries. Project files retain the individual records.
- New estimates include matched SE bias, jackknife Monte Carlo SE for that bias, congruence MCSE, bias MCSE and marginal Wilson intervals. They are descriptive. Only the existing lab criteria control candidate screening. Review matched denominators and failed attempts. A small or zero plug-in MCSE can be misleading with few replications.
- Optional follow-up designs use integer midpoints at saved decision changes, otherwise all available midpoints, and increment the seed. This is a user-directed refinement. A narrow region of adequacy can be missed. Verify candidate N independently.
- The engine now enforces the three-category minimum for ordinal invariance independently of the UI. It retains nested df changes and the requested inference method in individual records. The population reference comment now describes latent correlations. Exploratory ordinal rotation tolerance changed from 1e-6 to 1e-8. Recreate studies with this engine before comparing results.
- An optional project file checks the installed environment string and engine digest before simulation. The default repository remains dynamic. Version matching cannot guarantee identical binaries. No frozen repository ships with this release.

## Paired ordinal execution

Chromium 133 over local HTTP loaded real webR 0.6.1.9000 with R 4.6.0, lavaan 0.7-3, jsonlite 2.0.0 and bifactory 0.6.0 where required. The exported scripts ran in Linux R 4.5.0 with lavaan 0.7-4, jsonlite 1.9.1 and bifactory 0.6.2. Each pair shares engine, design and seed 2026. See tests/ordinal-pairs.csv and the separate examples archive. The four initial runs used one attempt each, five balanced categories and default parameters.

| Model | N | Maximum absolute estimate gap | Maximum absolute SE gap |
|---|---:|---:|---:|
| ESEM | 1000 | 5.76e-10 | 3.64e-8 |
| Bifactor | 2500 | 2.78e-4 | 0.00531035 |
| Anchored second order | 1000 | 4.51e-7 | 1.78e-7 |
| Metric invariance | 1000 total | p-value gap 2.58e-8 | Not applicable |

All four initial pairs were admissible. The comparison evaluates portability of the same implementation. It cannot independently validate an estimator.

## Sensitivity results

1. The largest bifactor discrepancy remains item 3, general loading, index 9. Tighter rotation tolerance left essentially the same gap as 0.5.0. Native delta inference gave SE 0.103488 and bordered inference 0.099072 at the same loading estimate 0.653116. Tighter optimizer controls failed in the two diagnostic variants. No switch in production inference was justified.
2. With 12 indicators at N=800, metric invariance used theta parameterization. The constraint Jacobians had ranks 12/12 and 57/57. Unadjusted chi-squares were 22.630 and 59.997 at df 66 and 93, also after refitting without rotation. Yet the adjusted difference changed from 23.627 (p=.6509) to 42.971 (p=.02634). The unrotated diagnostic has no established benchmark status. Full row rank alone does not establish correct adjustment or nesting. Independent calibration remains essential. Strict ordinal alternatives remain unsupported.
3. Native scientific, mocked compatibility, and population checks passed. The legacy smoke script stopped at the continuous bifactor N=500 post-check. Later assertions in that invocation remain untested. Failures count in all attempted denominators. The examples retain sensitivity output and the failed smoke log.
4. The native grid used two attempts per cell. Under both indicator types combined, ESEM returned 16/16 admissible attempts, second order 16/16 and bifactor 12/16 (7/8 ordinal and 5/8 continuous). Native grid counts for invariance are restricted to completed cells in native-grid.csv. No conclusions about power, coverage or Type I error follow from such small counts.

## Release evidence and scope

The frozen grid extract covers 56 attempts in 28 cells. Invariance contributes 8 valid attempts at seed 2026 with ordinal responses, two sample sizes and both effects. None rejected, including the four nonzero-effect attempts. These numbers are too sparse to support planning. All four invalid grid attempts involved bifactor post-estimation checks. Additional grid cells outside this extract are excluded. The separate native-only second-order example includes four attempts at each of N=500 and 700. Its eight native results were admissible. Browser parity for that longer run was not established at the audit cutoff.

The independent R summary check reproduced applicable browser metrics from the four paired projects (30 bifactor, 15 ESEM and 24 second-order parameter rows, plus the invariance rejection rate). This verifies arithmetic with the same inputs. It does not verify a separate implementation of the underlying estimators. Jackknife calculations were checked against direct deletion on a small test vector. No validated simultaneous decision rule was added.

Ten browser preset combinations opened correctly. Checks included matching projects and native results for all four labs, rejection of a mismatched pair, JSON and CSV downloads, and all ten pages at 390 and 1366 CSS pixels. A local test fixture exercised midpoint drafting. Word and Excel exports reopened with independent parsers. The browser tests used local HTTP. Live Pages deployment, long-run storage, all environment guard combinations and other browsers remain untested. Default dependencies can change. Release examples include diagnostic failures to support investigation.
